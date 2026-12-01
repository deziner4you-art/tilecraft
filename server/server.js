import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID, createHmac, timingSafeEqual } from 'crypto';
import { spawn } from 'child_process';
import { getDb } from './database.js';
import { registerPosRoutes } from './pos.js';
import { registerFinanceRoutes } from './finance.js';
import { createAuthMiddleware, ensureDefaultStoreAndOwner, registerAuthAndB2BRoutes, resolvePublicStore } from './auth.js';

const app = express();
const PORT = process.env.PORT || 5000;
const auth = createAuthMiddleware(getDb);
const { requireRole, requirePlan } = auth;
const proPlan = requirePlan('PRO', 'ENTERPRISE');
const entPlan = requirePlan('ENTERPRISE');

app.use(cors());
app.use(express.json({
  limit: '50mb',
  verify: (req, _res, buf) => { req.rawBody = buf; },
}));

// Auto-deploy webhook for GitHub push -> main (HMAC-SHA256 verified)
let deployInProgress = false;
app.post('/api/deploy/webhook', (req, res) => {
  const secret = process.env.DEPLOY_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ error: 'Auto-deploy webhook not configured on this server' });
  const sig = String(req.headers['x-hub-signature-256'] || '');
  const expected = 'sha256=' + createHmac('sha256', secret).update(req.rawBody || Buffer.alloc(0)).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }
  const event = String(req.headers['x-github-event'] || '');
  if (event === 'ping') return res.json({ ok: true, pong: true });
  if (event !== 'push' || req.body?.ref !== 'refs/heads/main') {
    return res.json({ ok: true, ignored: true, event, ref: req.body?.ref });
  }
  if (deployInProgress) return res.status(202).json({ ok: true, status: 'already_deploying' });

  deployInProgress = true;
  const projectRoot = path.resolve(__dirname, '..');
  const cmd = [
    `echo "=== Deploy started $(date -u) ===" >> deploy.log`,
    `git pull origin main >> deploy.log 2>&1`,
    `(git diff --name-only HEAD@{1} HEAD 2>/dev/null | grep -q package-lock.json && npm install >> deploy.log 2>&1 || true)`,
    `npm run build >> deploy.log 2>&1`,
    `pm2 restart tilecraft-backend >> deploy.log 2>&1`,
  ].join(' && ');
  const child = spawn('bash', ['-lc', cmd], { cwd: projectRoot, detached: true, stdio: 'ignore' });
  child.unref();
  setTimeout(() => { deployInProgress = false; }, 120000);
  res.status(202).json({ ok: true, status: 'deploying' });
});

// Static uploads directory (replaces Base64 DB bloat for multi-shop SaaS)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d' }));

app.post('/api/upload', requireRole('OWNER'), async (req, res) => {
  const { dataUrl } = req.body || {};
  if (typeof dataUrl !== 'string') return res.status(400).json({ error: 'dataUrl is required' });
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|pjpeg|jfif|webp|gif|avif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return res.status(400).json({ error: 'Only PNG, JPG, WEBP, AVIF, or GIF images are supported' });
  const rawType = m[1].toLowerCase();
  const ext = ['jpeg', 'pjpeg', 'jfif'].includes(rawType) ? 'jpg' : rawType;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 20 * 1024 * 1024) return res.status(413).json({ error: 'Image must be 20MB or smaller' });
  try {
    const storeFolder = String(req.user.storeId || 'default-store').replace(/[^a-zA-Z0-9_-]/g, '');
    const targetDir = path.join(UPLOAD_DIR, storeFolder);
    fs.mkdirSync(targetDir, { recursive: true });
    const fileName = `${randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(targetDir, fileName), buf);
    res.status(201).json({ url: `/uploads/${storeFolder}/${fileName}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Products API (Admin/Staff only, tenant-scoped)
app.get('/api/products', requireRole('OWNER', 'CASHIER', 'GODOWN_MANAGER'), async (req, res) => {
  try {
    const db = await getDb();
    const products = await db.all('SELECT * FROM products WHERE storeId = ?', [req.user.storeId]);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const TILE_TYPES = ['BOXED', 'CUSTOMIZED', 'IMPORTED'];
const PRICING_MODES = ['PER_BOX', 'PER_SQFT', 'PER_SQM', 'PER_RUNNING_FT', 'PER_PIECE'];

function productExtras(b) {
  const tileType = TILE_TYPES.includes(b.tileType) ? b.tileType : 'BOXED';
  const pricingMode = PRICING_MODES.includes(b.pricingMode) ? b.pricingMode : 'PER_BOX';
  return [
    b.sku || null,
    tileType,
    pricingMode,
    b.brandName || null,
    b.originCountry || null,
    Number(b.leadTimeDays) || 0,
    Number(b.minOrderArea) || 0,
    Number(b.purchaseCost) || 0,
    Number(b.wholesalePrice) || 0,
    b.lowStockThreshold === undefined || b.lowStockThreshold === '' ? 10 : Number(b.lowStockThreshold) || 0,
  ];
}

app.post('/api/products', requireRole('OWNER'), async (req, res) => {
  const b = req.body;
  try {
    const db = await getDb();
    await db.run(
      `INSERT INTO products (id, storeId, name, tileWidth, tileHeight, tilesPerBox, boxPrice, imageUrl, category,
        sku, tileType, pricingMode, brandName, originCountry, leadTimeDays, minOrderArea, purchaseCost, wholesalePrice, lowStockThreshold)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [b.id, req.user.storeId, b.name, b.tileWidth, b.tileHeight, b.tilesPerBox || 1, b.boxPrice, b.imageUrl, b.category, ...productExtras(b)]
    );
    res.status(201).json({ id: b.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/products/:id', requireRole('OWNER'), async (req, res) => {
  const b = req.body;
  try {
    const db = await getDb();
    await db.run(
      `UPDATE products SET name = ?, tileWidth = ?, tileHeight = ?, tilesPerBox = ?, boxPrice = ?, imageUrl = ?, category = ?,
        sku = ?, tileType = ?, pricingMode = ?, brandName = ?, originCountry = ?, leadTimeDays = ?, minOrderArea = ?,
        purchaseCost = ?, wholesalePrice = ?, lowStockThreshold = ?
       WHERE id = ? AND storeId = ?`,
      [b.name, b.tileWidth, b.tileHeight, b.tilesPerBox || 1, b.boxPrice, b.imageUrl, b.category, ...productExtras(b), req.params.id, req.user.storeId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', requireRole('OWNER'), async (req, res) => {
  try {
    const db = await getDb();
    const sid = req.user.storeId;
    await db.run('DELETE FROM stock_movements WHERE productId = ? AND storeId = ?', [req.params.id, sid]);
    await db.run('DELETE FROM product_batches WHERE productId = ? AND storeId = ?', [req.params.id, sid]);
    await db.run('DELETE FROM products WHERE id = ? AND storeId = ?', [req.params.id, sid]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Inventory, Batches & Stock Movements (PRO+ plan, tenant-scoped)
// ---------------------------------------------------------------------------
const newId = () => randomUUID();
const now = () => new Date().toISOString();

async function logMovement(db, m) {
  await db.run(
    `INSERT INTO stock_movements (id, storeId, productId, batchId, warehouseId, type, boxesDelta, tilesDelta, referenceId, note, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId(), m.storeId, m.productId, m.batchId || null, m.warehouseId || null, m.type, m.boxesDelta || 0, m.tilesDelta || 0, m.referenceId || null, m.note || null, now()]
  );
}

const toTiles = (boxes, loose, tpb) => boxes * tpb + loose;
const fromTiles = (total, tpb) => ({ boxes: Math.floor(total / tpb), loose: total % tpb });

app.get('/api/warehouses', requireRole('OWNER', 'GODOWN_MANAGER', 'CASHIER'), proPlan, async (req, res) => {
  try {
    const db = await getDb();
    res.json(await db.all('SELECT * FROM warehouses WHERE storeId = ? ORDER BY name', [req.user.storeId]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/warehouses', requireRole('OWNER', 'GODOWN_MANAGER'), entPlan, async (req, res) => {
  const { name, location } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });
  try {
    const db = await getDb();
    const id = newId();
    await db.run('INSERT INTO warehouses (id, storeId, name, location) VALUES (?, ?, ?, ?)', [id, req.user.storeId, name, location || '']);
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/inventory', requireRole('OWNER', 'GODOWN_MANAGER'), proPlan, async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(`
      SELECT p.id, p.name, p.sku, p.category, p.tileType, p.pricingMode, p.originCountry, p.brandName,
             p.tilesPerBox, p.boxPrice, p.purchaseCost, p.leadTimeDays, p.lowStockThreshold, p.imageUrl,
             COALESCE(SUM(b.boxesAvailable), 0) AS totalBoxes,
             COALESCE(SUM(b.looseTiles), 0) AS looseTiles,
             COALESCE(SUM(b.damagedTiles), 0) AS damagedTiles,
             COALESCE(SUM(b.reservedBoxes), 0) AS reservedBoxes,
             COALESCE(SUM(b.boxesAvailable * b.landedCostPerUnit), 0) AS stockValue,
             COUNT(b.id) AS batchCount
      FROM products p
      LEFT JOIN product_batches b ON b.productId = p.id AND b.storeId = p.storeId
      WHERE p.storeId = ?
      GROUP BY p.id
      ORDER BY p.name
    `, [req.user.storeId]);
    const result = rows.map((r) => {
      const availableBoxes = r.totalBoxes - r.reservedBoxes;
      let status = 'IN_STOCK';
      if (r.tileType === 'CUSTOMIZED' && r.totalBoxes <= 0) status = 'MADE_TO_ORDER';
      else if (availableBoxes <= 0) status = 'OUT_OF_STOCK';
      else if (availableBoxes <= r.lowStockThreshold) status = 'LOW_STOCK';
      return { ...r, availableBoxes, status };
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/inventory/low-stock', requireRole('OWNER', 'GODOWN_MANAGER'), proPlan, async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(`
      SELECT p.id, p.name, p.tileType, p.lowStockThreshold,
             COALESCE(SUM(b.boxesAvailable - b.reservedBoxes), 0) AS availableBoxes
      FROM products p
      LEFT JOIN product_batches b ON b.productId = p.id AND b.storeId = p.storeId
      WHERE p.storeId = ? AND p.tileType != 'CUSTOMIZED'
      GROUP BY p.id
      HAVING availableBoxes <= p.lowStockThreshold
      ORDER BY availableBoxes ASC
    `, [req.user.storeId]);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/products/:id/batches', requireRole('OWNER', 'GODOWN_MANAGER', 'CASHIER'), proPlan, async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(
      `SELECT b.*, w.name AS warehouseName
       FROM product_batches b LEFT JOIN warehouses w ON w.id = b.warehouseId
       WHERE b.productId = ? AND b.storeId = ? ORDER BY b.createdAt DESC`,
      [req.params.id, req.user.storeId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/stock/in', requireRole('OWNER', 'GODOWN_MANAGER'), proPlan, async (req, res) => {
  const b = req.body;
  const sid = req.user.storeId;
  const boxes = Number(b.boxes) || 0;
  const loose = Number(b.looseTiles) || 0;
  if (!b.productId) return res.status(400).json({ error: 'productId is required' });
  if (boxes < 0 || loose < 0 || boxes + loose <= 0) return res.status(400).json({ error: 'Quantity must be greater than zero' });
  try {
    const db = await getDb();
    const product = await db.get('SELECT * FROM products WHERE id = ? AND storeId = ?', [b.productId, sid]);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    let warehouseId = b.warehouseId;
    if (!warehouseId) {
      const defWh = await db.get('SELECT id FROM warehouses WHERE storeId = ? LIMIT 1', [sid]);
      warehouseId = defWh ? defWh.id : 'main-showroom';
    }
    const qtyForCost = boxes > 0 ? boxes : 1;
    const unitPrice = Number(b.unitPrice);
    const hasCost = Number.isFinite(unitPrice) && unitPrice > 0;
    const exchangeRate = Number(b.exchangeRate) > 0 ? Number(b.exchangeRate) : 1;
    const extras = (Number(b.freight) || 0) + (Number(b.customs) || 0) + (Number(b.clearing) || 0) + (Number(b.otherCosts) || 0);
    const landedCost = hasCost
      ? (unitPrice * exchangeRate * qtyForCost + extras) / qtyForCost
      : Number(product.purchaseCost) || 0;

    const batchCode = b.batchCode || null;
    const shadeNo = b.shadeNo || null;
    const existing = batchCode
      ? await db.get(
          "SELECT * FROM product_batches WHERE storeId = ? AND productId = ? AND warehouseId = ? AND batchCode = ? AND COALESCE(shadeNo, '') = ?",
          [sid, b.productId, warehouseId, batchCode, shadeNo || '']
        )
      : null;

    let batchId;
    if (existing) {
      batchId = existing.id;
      const oldTotal = toTiles(existing.boxesAvailable, existing.looseTiles, product.tilesPerBox);
      const addTotal = toTiles(boxes, loose, product.tilesPerBox);
      const { boxes: nb, loose: nl } = fromTiles(oldTotal + addTotal, product.tilesPerBox);
      const oldQty = existing.boxesAvailable || 0;
      const newQty = oldQty + boxes;
      const avgCost = newQty > 0 ? ((existing.landedCostPerUnit || 0) * oldQty + landedCost * boxes) / newQty : landedCost;
      await db.run(
        'UPDATE product_batches SET boxesAvailable = ?, looseTiles = ?, landedCostPerUnit = ? WHERE id = ? AND storeId = ?',
        [nb, nl, avgCost, batchId, sid]
      );
    } else {
      batchId = newId();
      const { boxes: nb, loose: nl } = fromTiles(toTiles(boxes, loose, product.tilesPerBox), product.tilesPerBox);
      await db.run(
        `INSERT INTO product_batches (id, storeId, productId, warehouseId, batchCode, shadeNo, caliber, containerNo, supplierName,
          landedCostPerUnit, boxesAvailable, looseTiles, damagedTiles, reservedBoxes, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
        [batchId, sid, b.productId, warehouseId, batchCode, shadeNo, b.caliber || null, b.containerNo || null, b.supplierName || null, landedCost, nb, nl, now()]
      );
    }

    if (hasCost) await db.run('UPDATE products SET purchaseCost = ? WHERE id = ? AND storeId = ?', [landedCost, b.productId, sid]);

    await logMovement(db, {
      storeId: sid, productId: b.productId, batchId, warehouseId, type: 'STOCK_IN',
      boxesDelta: boxes, tilesDelta: loose, referenceId: b.containerNo, note: b.note,
    });
    res.status(201).json({ batchId, landedCostPerUnit: landedCost });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/stock/breakage', requireRole('OWNER', 'GODOWN_MANAGER'), proPlan, async (req, res) => {
  const { batchId, boxes = 0, tiles = 0, note } = req.body;
  const sid = req.user.storeId;
  const total = Number(boxes) || 0;
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM product_batches WHERE id = ? AND storeId = ?', [batchId, sid]);
    if (!batch) return res.status(404).json({ error: 'Batch not found' });
    const product = await db.get('SELECT tilesPerBox FROM products WHERE id = ? AND storeId = ?', [batch.productId, sid]);
    const tpb = product.tilesPerBox || 1;
    const damaged = total * tpb + (Number(tiles) || 0);
    if (damaged <= 0) return res.status(400).json({ error: 'Damaged quantity must be greater than zero' });
    const have = toTiles(batch.boxesAvailable, batch.looseTiles, tpb);
    if (damaged > have) return res.status(400).json({ error: 'Damaged quantity exceeds batch stock' });
    const { boxes: nb, loose: nl } = fromTiles(have - damaged, tpb);
    await db.run(
      'UPDATE product_batches SET boxesAvailable = ?, looseTiles = ?, damagedTiles = damagedTiles + ? WHERE id = ? AND storeId = ?',
      [nb, nl, damaged, batchId, sid]
    );
    await logMovement(db, {
      storeId: sid, productId: batch.productId, batchId, warehouseId: batch.warehouseId, type: 'BREAKAGE',
      boxesDelta: -total, tilesDelta: -(Number(tiles) || 0), note,
    });
    res.json({ success: true, damagedTiles: damaged });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/stock/adjust', requireRole('OWNER', 'GODOWN_MANAGER'), proPlan, async (req, res) => {
  const { batchId, type = 'ADJUST', boxesDelta = 0, tilesDelta = 0, note } = req.body;
  const sid = req.user.storeId;
  if (!['ADJUST', 'RETURN', 'SALE'].includes(type)) return res.status(400).json({ error: 'Invalid type' });
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM product_batches WHERE id = ? AND storeId = ?', [batchId, sid]);
    if (!batch) return res.status(404).json({ error: 'Batch not found' });
    const product = await db.get('SELECT tilesPerBox FROM products WHERE id = ? AND storeId = ?', [batch.productId, sid]);
    const tpb = product.tilesPerBox || 1;
    const delta = (Number(boxesDelta) || 0) * tpb + (Number(tilesDelta) || 0);
    if (delta === 0) return res.status(400).json({ error: 'Quantity cannot be zero' });
    const next = toTiles(batch.boxesAvailable, batch.looseTiles, tpb) + delta;
    if (next < 0) return res.status(400).json({ error: 'Stock cannot go below zero' });
    const { boxes: nb, loose: nl } = fromTiles(next, tpb);
    await db.run('UPDATE product_batches SET boxesAvailable = ?, looseTiles = ? WHERE id = ? AND storeId = ?', [nb, nl, batchId, sid]);
    await logMovement(db, {
      storeId: sid, productId: batch.productId, batchId, warehouseId: batch.warehouseId, type,
      boxesDelta: Number(boxesDelta) || 0, tilesDelta: Number(tilesDelta) || 0, note,
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/stock/reserve', requireRole('OWNER', 'GODOWN_MANAGER', 'CASHIER'), proPlan, async (req, res) => {
  const { batchId, boxes, release = false, note } = req.body;
  const sid = req.user.storeId;
  const qty = Number(boxes) || 0;
  if (qty <= 0) return res.status(400).json({ error: 'Boxes must be greater than zero' });
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM product_batches WHERE id = ? AND storeId = ?', [batchId, sid]);
    if (!batch) return res.status(404).json({ error: 'Batch not found' });
    const next = batch.reservedBoxes + (release ? -qty : qty);
    if (next < 0) return res.status(400).json({ error: 'Cannot release more than reserved' });
    if (next > batch.boxesAvailable) return res.status(400).json({ error: 'Cannot reserve more than available boxes' });
    await db.run('UPDATE product_batches SET reservedBoxes = ? WHERE id = ? AND storeId = ?', [next, batchId, sid]);
    await logMovement(db, {
      storeId: sid, productId: batch.productId, batchId, warehouseId: batch.warehouseId,
      type: release ? 'RELEASE' : 'RESERVE', boxesDelta: release ? qty : -qty, note,
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/stock/transfer', requireRole('OWNER', 'GODOWN_MANAGER'), entPlan, async (req, res) => {
  const { batchId, toWarehouseId, boxes, note } = req.body;
  const sid = req.user.storeId;
  const qty = Number(boxes) || 0;
  if (qty <= 0) return res.status(400).json({ error: 'Boxes must be greater than zero' });
  try {
    const db = await getDb();
    const src = await db.get('SELECT * FROM product_batches WHERE id = ? AND storeId = ?', [batchId, sid]);
    if (!src) return res.status(404).json({ error: 'Batch not found' });
    if (src.warehouseId === toWarehouseId) return res.status(400).json({ error: 'Source and target godown are the same' });
    if (qty > src.boxesAvailable - src.reservedBoxes) return res.status(400).json({ error: 'Not enough free boxes to transfer' });
    const target = await db.get('SELECT id FROM warehouses WHERE id = ? AND storeId = ?', [toWarehouseId, sid]);
    if (!target) return res.status(404).json({ error: 'Target godown not found' });

    await db.run('UPDATE product_batches SET boxesAvailable = boxesAvailable - ? WHERE id = ? AND storeId = ?', [qty, batchId, sid]);
    const dest = await db.get(
      "SELECT * FROM product_batches WHERE storeId = ? AND productId = ? AND warehouseId = ? AND COALESCE(batchCode, '') = ? AND COALESCE(shadeNo, '') = ?",
      [sid, src.productId, toWarehouseId, src.batchCode || '', src.shadeNo || '']
    );
    let destId;
    if (dest) {
      destId = dest.id;
      await db.run('UPDATE product_batches SET boxesAvailable = boxesAvailable + ? WHERE id = ? AND storeId = ?', [qty, destId, sid]);
    } else {
      destId = newId();
      await db.run(
        `INSERT INTO product_batches (id, storeId, productId, warehouseId, batchCode, shadeNo, caliber, containerNo, supplierName,
          landedCostPerUnit, boxesAvailable, looseTiles, damagedTiles, reservedBoxes, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)`,
        [destId, sid, src.productId, toWarehouseId, src.batchCode, src.shadeNo, src.caliber, src.containerNo, src.supplierName, src.landedCostPerUnit, qty, now()]
      );
    }
    await logMovement(db, { storeId: sid, productId: src.productId, batchId, warehouseId: src.warehouseId, type: 'GODOWN_TRANSFER', boxesDelta: -qty, referenceId: destId, note });
    await logMovement(db, { storeId: sid, productId: src.productId, batchId: destId, warehouseId: toWarehouseId, type: 'GODOWN_TRANSFER', boxesDelta: qty, referenceId: batchId, note });
    res.json({ success: true, targetBatchId: destId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/stock/movements', requireRole('OWNER', 'GODOWN_MANAGER'), proPlan, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const sid = req.user.storeId;
  try {
    const db = await getDb();
    const params = [sid];
    let where = 'WHERE m.storeId = ?';
    if (req.query.productId) { where += ' AND m.productId = ?'; params.push(req.query.productId); }
    const rows = await db.all(
      `SELECT m.*, p.name AS productName, b.batchCode, b.shadeNo, w.name AS warehouseName
       FROM stock_movements m
       LEFT JOIN products p ON p.id = m.productId
       LEFT JOIN product_batches b ON b.id = m.batchId
       LEFT JOIN warehouses w ON w.id = m.warehouseId
       ${where} ORDER BY m.createdAt DESC LIMIT ?`,
      [...params, limit]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Public Storefront APIs (scoped by ?store=<slug>, defaults to default-store)
// ---------------------------------------------------------------------------
app.get('/api/public/products', async (req, res) => {
  try {
    const resolved = await resolvePublicStore(getDb, req);
    if (resolved.error) return res.status(resolved.status).json({ error: resolved.error });
    const db = await getDb();
    const rows = await db.all(`
      SELECT p.id, p.name, p.tileWidth, p.tileHeight, p.tilesPerBox, p.boxPrice, p.imageUrl, p.category,
             p.sku, p.tileType, p.pricingMode, p.brandName, p.originCountry, p.leadTimeDays, p.minOrderArea,
             p.lowStockThreshold,
             COALESCE(SUM(b.boxesAvailable - b.reservedBoxes), 0) AS availableBoxes,
             COUNT(b.id) AS batchCount
      FROM products p
      LEFT JOIN product_batches b ON b.productId = p.id AND b.storeId = p.storeId
      WHERE p.storeId = ?
      GROUP BY p.id
    `, [resolved.store.id]);
    res.json(rows.map(({ availableBoxes, batchCount, lowStockThreshold, ...p }) => {
      let stockStatus = 'IN_STOCK';
      if (p.tileType === 'CUSTOMIZED' && availableBoxes <= 0) stockStatus = 'MADE_TO_ORDER';
      else if (availableBoxes <= 0) stockStatus = batchCount === 0 ? 'ON_REQUEST' : 'OUT_OF_STOCK';
      else if (availableBoxes <= lowStockThreshold) stockStatus = 'LOW_STOCK';
      return { ...p, stockStatus };
    }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const SETTING_KEYS = ['shopName', 'whatsappNumber', 'address', 'defaultWastage', 'publicUrl'];

app.get('/api/settings', async (req, res) => {
  try {
    const resolved = await resolvePublicStore(getDb, req);
    if (resolved.error) return res.status(resolved.status).json({ error: resolved.error });
    const db = await getDb();
    const rows = await db.all('SELECT key, value FROM store_settings WHERE storeId = ?', [resolved.store.id]);
    const out = {
      shopName: resolved.store.name || 'TileCraft Pro',
      whatsappNumber: '',
      address: '',
      defaultWastage: '10',
      publicUrl: '',
      storeSlug: resolved.store.slug,
      planTier: resolved.store.planTier,
    };
    rows.forEach((r) => { if (SETTING_KEYS.includes(r.key)) out[r.key] = r.value; });
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings', requireRole('OWNER'), async (req, res) => {
  try {
    const db = await getDb();
    const sid = req.user.storeId;
    for (const k of SETTING_KEYS) {
      if (req.body[k] !== undefined) {
        await db.run(
          'INSERT INTO store_settings (storeId, key, value) VALUES (?, ?, ?) ON CONFLICT(storeId, key) DO UPDATE SET value = excluded.value',
          [sid, k, String(req.body[k])]
        );
      }
    }
    if (req.body.shopName) {
      await db.run('UPDATE stores SET name = ? WHERE id = ?', [String(req.body.shopName).trim(), sid]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Customer quote requests (public POST scoped by ?store=<slug>)
app.post('/api/quotes', async (req, res) => {
  const { customerName, customerPhone, items, total } = req.body;
  if (!customerName || !customerPhone) return res.status(400).json({ error: 'Name and phone are required' });
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Quote has no items' });
  try {
    const resolved = await resolvePublicStore(getDb, req);
    if (resolved.error) return res.status(resolved.status).json({ error: resolved.error });
    const db = await getDb();
    const id = randomUUID();
    await db.run(
      'INSERT INTO quotes (id, storeId, customerName, customerPhone, itemsJson, total, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, resolved.store.id, String(customerName).slice(0, 100), String(customerPhone).slice(0, 30), JSON.stringify(items), Number(total) || 0, 'NEW', new Date().toISOString()]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/quotes', requireRole('OWNER', 'CASHIER'), async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT * FROM quotes WHERE storeId = ? ORDER BY createdAt DESC LIMIT 200', [req.user.storeId]);
    res.json(rows.map((r) => ({ ...r, items: JSON.parse(r.itemsJson), itemsJson: undefined })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/quotes/:id', requireRole('OWNER', 'CASHIER'), async (req, res) => {
  const { status } = req.body;
  if (!['NEW', 'CONTACTED', 'CONVERTED', 'LOST'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  try {
    const db = await getDb();
    await db.run('UPDATE quotes SET status = ? WHERE id = ? AND storeId = ?', [status, req.params.id, req.user.storeId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/quotes/:id', requireRole('OWNER', 'CASHIER'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM quotes WHERE id = ? AND storeId = ?', [req.params.id, req.user.storeId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Banners API (public GET scoped by ?store=<slug>, admin writes scoped by req.user.storeId)
app.get('/api/banners', async (req, res) => {
  try {
    const resolved = await resolvePublicStore(getDb, req);
    if (resolved.error) return res.status(resolved.status).json({ error: resolved.error });
    const db = await getDb();
    const banners = await db.all('SELECT * FROM banners WHERE storeId = ?', [resolved.store.id]);
    res.json(banners);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/banners', requireRole('OWNER'), async (req, res) => {
  const { id, title, subtitle, image, bgColor } = req.body;
  try {
    const db = await getDb();
    await db.run(
      'INSERT INTO banners (id, storeId, title, subtitle, image, bgColor) VALUES (?, ?, ?, ?, ?, ?)',
      [id, req.user.storeId, title, subtitle, image, bgColor]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/banners/:id', requireRole('OWNER'), async (req, res) => {
  const { title, subtitle, image, bgColor } = req.body;
  try {
    const db = await getDb();
    await db.run(
      'UPDATE banners SET title = ?, subtitle = ?, image = ?, bgColor = ? WHERE id = ? AND storeId = ?',
      [title, subtitle, image, bgColor, req.params.id, req.user.storeId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/banners/:id', requireRole('OWNER'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM banners WHERE id = ? AND storeId = ?', [req.params.id, req.user.storeId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

registerAuthAndB2BRoutes(app, getDb, auth);
registerPosRoutes(app, getDb, auth);
registerFinanceRoutes(app, getDb, auth);

ensureDefaultStoreAndOwner(getDb).catch((err) => console.error('Failed to seed default owner:', err));

// Serve built Vite frontend in production (single-service deploy)
const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
