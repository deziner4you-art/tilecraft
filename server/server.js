import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import { getDb } from './database.js';
import { registerPosRoutes } from './pos.js';
import { registerFinanceRoutes } from './finance.js';
import { createAuthMiddleware, ensureDefaultStoreAndOwner, registerAuthAndB2BRoutes } from './auth.js';

const app = express();
const PORT = process.env.PORT || 5000;
const auth = createAuthMiddleware(getDb);
const { requireRole } = auth;

app.use(cors());
app.use(express.json({ limit: '50mb' })); // For base64 images

// Products API (Admin/Staff only — storefront uses /api/public/products)
app.get('/api/products', requireRole('OWNER', 'CASHIER', 'GODOWN_MANAGER'), async (req, res) => {
  try {
    const db = await getDb();
    const products = await db.all('SELECT * FROM products');
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const TILE_TYPES = ['BOXED', 'CUSTOMIZED', 'IMPORTED'];
const PRICING_MODES = ['PER_BOX', 'PER_SQFT', 'PER_SQM', 'PER_RUNNING_FT', 'PER_PIECE'];

// Normalizes the Phase 1 product fields (all optional so older clients keep working)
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
      `INSERT INTO products (id, name, tileWidth, tileHeight, tilesPerBox, boxPrice, imageUrl, category,
        sku, tileType, pricingMode, brandName, originCountry, leadTimeDays, minOrderArea, purchaseCost, wholesalePrice, lowStockThreshold)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [b.id, b.name, b.tileWidth, b.tileHeight, b.tilesPerBox || 1, b.boxPrice, b.imageUrl, b.category, ...productExtras(b)]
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
       WHERE id = ?`,
      [b.name, b.tileWidth, b.tileHeight, b.tilesPerBox || 1, b.boxPrice, b.imageUrl, b.category, ...productExtras(b), req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', requireRole('OWNER'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM stock_movements WHERE productId = ?', [req.params.id]);
    await db.run('DELETE FROM product_batches WHERE productId = ?', [req.params.id]);
    await db.run('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Phase 1: Inventory, Batches & Stock Movements
// ---------------------------------------------------------------------------
const newId = () => randomUUID();
const now = () => new Date().toISOString();

async function logMovement(db, m) {
  await db.run(
    `INSERT INTO stock_movements (id, productId, batchId, warehouseId, type, boxesDelta, tilesDelta, referenceId, note, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId(), m.productId, m.batchId || null, m.warehouseId || null, m.type, m.boxesDelta || 0, m.tilesDelta || 0, m.referenceId || null, m.note || null, now()]
  );
}

// Total tiles in a batch <-> (boxes, loose) normalisation
const toTiles = (boxes, loose, tpb) => boxes * tpb + loose;
const fromTiles = (total, tpb) => ({ boxes: Math.floor(total / tpb), loose: total % tpb });

// Warehouses
app.get('/api/warehouses', requireRole('OWNER', 'GODOWN_MANAGER', 'CASHIER'), async (req, res) => {
  try {
    const db = await getDb();
    res.json(await db.all('SELECT * FROM warehouses ORDER BY name'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/warehouses', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
  const { name, location } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });
  try {
    const db = await getDb();
    const id = newId();
    await db.run('INSERT INTO warehouses (id, name, location) VALUES (?, ?, ?)', [id, name, location || '']);
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Inventory summary: one row per product with aggregated stock
app.get('/api/inventory', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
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
      LEFT JOIN product_batches b ON b.productId = p.id
      GROUP BY p.id
      ORDER BY p.name
    `);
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

// Low-stock alerts
app.get('/api/inventory/low-stock', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(`
      SELECT p.id, p.name, p.tileType, p.lowStockThreshold,
             COALESCE(SUM(b.boxesAvailable - b.reservedBoxes), 0) AS availableBoxes
      FROM products p
      LEFT JOIN product_batches b ON b.productId = p.id
      WHERE p.tileType != 'CUSTOMIZED'
      GROUP BY p.id
      HAVING availableBoxes <= p.lowStockThreshold
      ORDER BY availableBoxes ASC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Batches of a product
app.get('/api/products/:id/batches', requireRole('OWNER', 'GODOWN_MANAGER', 'CASHIER'), async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(
      `SELECT b.*, w.name AS warehouseName
       FROM product_batches b LEFT JOIN warehouses w ON w.id = b.warehouseId
       WHERE b.productId = ? ORDER BY b.createdAt DESC`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Stock IN (factory purchase / container arrival) with landed cost engine
// Landed cost per unit = (unitPrice * exchangeRate * qty + freight + customs + clearing + other) / qty
app.post('/api/stock/in', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
  const b = req.body;
  const boxes = Number(b.boxes) || 0;
  const loose = Number(b.looseTiles) || 0;
  if (!b.productId) return res.status(400).json({ error: 'productId is required' });
  if (boxes < 0 || loose < 0 || boxes + loose <= 0) return res.status(400).json({ error: 'Quantity must be greater than zero' });
  try {
    const db = await getDb();
    const product = await db.get('SELECT * FROM products WHERE id = ?', [b.productId]);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const warehouseId = b.warehouseId || 'main-showroom';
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
          'SELECT * FROM product_batches WHERE productId = ? AND warehouseId = ? AND batchCode = ? AND COALESCE(shadeNo, \'\') = ?',
          [b.productId, warehouseId, batchCode, shadeNo || '']
        )
      : null;

    let batchId;
    if (existing) {
      batchId = existing.id;
      const oldTotal = toTiles(existing.boxesAvailable, existing.looseTiles, product.tilesPerBox);
      const addTotal = toTiles(boxes, loose, product.tilesPerBox);
      const { boxes: nb, loose: nl } = fromTiles(oldTotal + addTotal, product.tilesPerBox);
      // weighted average landed cost
      const oldQty = existing.boxesAvailable || 0;
      const newQty = oldQty + boxes;
      const avgCost = newQty > 0 ? ((existing.landedCostPerUnit || 0) * oldQty + landedCost * boxes) / newQty : landedCost;
      await db.run(
        'UPDATE product_batches SET boxesAvailable = ?, looseTiles = ?, landedCostPerUnit = ? WHERE id = ?',
        [nb, nl, avgCost, batchId]
      );
    } else {
      batchId = newId();
      const { boxes: nb, loose: nl } = fromTiles(toTiles(boxes, loose, product.tilesPerBox), product.tilesPerBox);
      await db.run(
        `INSERT INTO product_batches (id, productId, warehouseId, batchCode, shadeNo, caliber, containerNo, supplierName,
          landedCostPerUnit, boxesAvailable, looseTiles, damagedTiles, reservedBoxes, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
        [batchId, b.productId, warehouseId, batchCode, shadeNo, b.caliber || null, b.containerNo || null, b.supplierName || null, landedCost, nb, nl, now()]
      );
    }

    // Keep product's latest purchase cost in sync for reporting
    if (hasCost) await db.run('UPDATE products SET purchaseCost = ? WHERE id = ?', [landedCost, b.productId]);

    await logMovement(db, {
      productId: b.productId, batchId, warehouseId, type: 'STOCK_IN',
      boxesDelta: boxes, tilesDelta: loose, referenceId: b.containerNo, note: b.note,
    });
    res.status(201).json({ batchId, landedCostPerUnit: landedCost });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Breakage / damage log: moves tiles out of sellable stock into damagedTiles
app.post('/api/stock/breakage', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
  const { batchId, boxes = 0, tiles = 0, note } = req.body;
  const total = (Number(boxes) || 0) ;
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM product_batches WHERE id = ?', [batchId]);
    if (!batch) return res.status(404).json({ error: 'Batch not found' });
    const product = await db.get('SELECT tilesPerBox FROM products WHERE id = ?', [batch.productId]);
    const tpb = product.tilesPerBox || 1;
    const damaged = total * tpb + (Number(tiles) || 0);
    if (damaged <= 0) return res.status(400).json({ error: 'Damaged quantity must be greater than zero' });
    const have = toTiles(batch.boxesAvailable, batch.looseTiles, tpb);
    if (damaged > have) return res.status(400).json({ error: 'Damaged quantity exceeds batch stock' });
    const { boxes: nb, loose: nl } = fromTiles(have - damaged, tpb);
    await db.run(
      'UPDATE product_batches SET boxesAvailable = ?, looseTiles = ?, damagedTiles = damagedTiles + ? WHERE id = ?',
      [nb, nl, damaged, batchId]
    );
    await logMovement(db, {
      productId: batch.productId, batchId, warehouseId: batch.warehouseId, type: 'BREAKAGE',
      boxesDelta: -total, tilesDelta: -(Number(tiles) || 0), note,
    });
    res.json({ success: true, damagedTiles: damaged });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manual adjustment (RETURN adds, SALE/ADJUST can subtract). boxesDelta may be negative.
app.post('/api/stock/adjust', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
  const { batchId, type = 'ADJUST', boxesDelta = 0, tilesDelta = 0, note } = req.body;
  if (!['ADJUST', 'RETURN', 'SALE'].includes(type)) return res.status(400).json({ error: 'Invalid type' });
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM product_batches WHERE id = ?', [batchId]);
    if (!batch) return res.status(404).json({ error: 'Batch not found' });
    const product = await db.get('SELECT tilesPerBox FROM products WHERE id = ?', [batch.productId]);
    const tpb = product.tilesPerBox || 1;
    const delta = (Number(boxesDelta) || 0) * tpb + (Number(tilesDelta) || 0);
    if (delta === 0) return res.status(400).json({ error: 'Quantity cannot be zero' });
    const next = toTiles(batch.boxesAvailable, batch.looseTiles, tpb) + delta;
    if (next < 0) return res.status(400).json({ error: 'Stock cannot go below zero' });
    const { boxes: nb, loose: nl } = fromTiles(next, tpb);
    await db.run('UPDATE product_batches SET boxesAvailable = ?, looseTiles = ? WHERE id = ?', [nb, nl, batchId]);
    await logMovement(db, {
      productId: batch.productId, batchId, warehouseId: batch.warehouseId, type,
      boxesDelta: Number(boxesDelta) || 0, tilesDelta: Number(tilesDelta) || 0, note,
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reserve / release boxes for a customer advance hold
app.post('/api/stock/reserve', requireRole('OWNER', 'GODOWN_MANAGER', 'CASHIER'), async (req, res) => {
  const { batchId, boxes, release = false, note } = req.body;
  const qty = Number(boxes) || 0;
  if (qty <= 0) return res.status(400).json({ error: 'Boxes must be greater than zero' });
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM product_batches WHERE id = ?', [batchId]);
    if (!batch) return res.status(404).json({ error: 'Batch not found' });
    const next = batch.reservedBoxes + (release ? -qty : qty);
    if (next < 0) return res.status(400).json({ error: 'Cannot release more than reserved' });
    if (next > batch.boxesAvailable) return res.status(400).json({ error: 'Cannot reserve more than available boxes' });
    await db.run('UPDATE product_batches SET reservedBoxes = ? WHERE id = ?', [next, batchId]);
    await logMovement(db, {
      productId: batch.productId, batchId, warehouseId: batch.warehouseId,
      type: release ? 'RELEASE' : 'RESERVE', boxesDelta: release ? qty : -qty, note,
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Transfer boxes between godowns (moves into/creates a matching batch at the target)
app.post('/api/stock/transfer', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
  const { batchId, toWarehouseId, boxes, note } = req.body;
  const qty = Number(boxes) || 0;
  if (qty <= 0) return res.status(400).json({ error: 'Boxes must be greater than zero' });
  try {
    const db = await getDb();
    const src = await db.get('SELECT * FROM product_batches WHERE id = ?', [batchId]);
    if (!src) return res.status(404).json({ error: 'Batch not found' });
    if (src.warehouseId === toWarehouseId) return res.status(400).json({ error: 'Source and target godown are the same' });
    if (qty > src.boxesAvailable - src.reservedBoxes) return res.status(400).json({ error: 'Not enough free boxes to transfer' });
    const target = await db.get('SELECT id FROM warehouses WHERE id = ?', [toWarehouseId]);
    if (!target) return res.status(404).json({ error: 'Target godown not found' });

    await db.run('UPDATE product_batches SET boxesAvailable = boxesAvailable - ? WHERE id = ?', [qty, batchId]);
    const dest = await db.get(
      'SELECT * FROM product_batches WHERE productId = ? AND warehouseId = ? AND COALESCE(batchCode, \'\') = ? AND COALESCE(shadeNo, \'\') = ?',
      [src.productId, toWarehouseId, src.batchCode || '', src.shadeNo || '']
    );
    let destId;
    if (dest) {
      destId = dest.id;
      await db.run('UPDATE product_batches SET boxesAvailable = boxesAvailable + ? WHERE id = ?', [qty, destId]);
    } else {
      destId = newId();
      await db.run(
        `INSERT INTO product_batches (id, productId, warehouseId, batchCode, shadeNo, caliber, containerNo, supplierName,
          landedCostPerUnit, boxesAvailable, looseTiles, damagedTiles, reservedBoxes, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)`,
        [destId, src.productId, toWarehouseId, src.batchCode, src.shadeNo, src.caliber, src.containerNo, src.supplierName, src.landedCostPerUnit, qty, now()]
      );
    }
    await logMovement(db, { productId: src.productId, batchId, warehouseId: src.warehouseId, type: 'GODOWN_TRANSFER', boxesDelta: -qty, referenceId: destId, note });
    await logMovement(db, { productId: src.productId, batchId: destId, warehouseId: toWarehouseId, type: 'GODOWN_TRANSFER', boxesDelta: qty, referenceId: batchId, note });
    res.json({ success: true, targetBatchId: destId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Movement history (audit trail)
app.get('/api/stock/movements', requireRole('OWNER', 'GODOWN_MANAGER'), async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  try {
    const db = await getDb();
    const params = [];
    let where = '';
    if (req.query.productId) { where = 'WHERE m.productId = ?'; params.push(req.query.productId); }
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
// Phase 2: Public storefront API (never exposes cost, wholesale price or exact stock)
// ---------------------------------------------------------------------------
app.get('/api/public/products', async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(`
      SELECT p.id, p.name, p.tileWidth, p.tileHeight, p.tilesPerBox, p.boxPrice, p.imageUrl, p.category,
             p.sku, p.tileType, p.pricingMode, p.brandName, p.originCountry, p.leadTimeDays, p.minOrderArea,
             p.lowStockThreshold,
             COALESCE(SUM(b.boxesAvailable - b.reservedBoxes), 0) AS availableBoxes,
             COUNT(b.id) AS batchCount
      FROM products p
      LEFT JOIN product_batches b ON b.productId = p.id
      GROUP BY p.id
    `);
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

// Shop settings (name, WhatsApp number for quotes, address)
const SETTING_KEYS = ['shopName', 'whatsappNumber', 'address', 'defaultWastage', 'publicUrl'];

app.get('/api/settings', async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT key, value FROM settings');
    const out = { shopName: 'TileCraft Pro', whatsappNumber: '', address: '', defaultWastage: '10', publicUrl: '' };
    rows.forEach((r) => { if (SETTING_KEYS.includes(r.key)) out[r.key] = r.value; });
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings', requireRole('OWNER'), async (req, res) => {
  try {
    const db = await getDb();
    for (const k of SETTING_KEYS) {
      if (req.body[k] !== undefined) {
        await db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [k, String(req.body[k])]);
      }
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Customer quote requests
app.post('/api/quotes', async (req, res) => {
  const { customerName, customerPhone, items, total } = req.body;
  if (!customerName || !customerPhone) return res.status(400).json({ error: 'Name and phone are required' });
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Quote has no items' });
  try {
    const db = await getDb();
    const id = randomUUID();
    await db.run(
      'INSERT INTO quotes (id, customerName, customerPhone, itemsJson, total, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, String(customerName).slice(0, 100), String(customerPhone).slice(0, 30), JSON.stringify(items), Number(total) || 0, 'NEW', new Date().toISOString()]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/quotes', requireRole('OWNER', 'CASHIER'), async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT * FROM quotes ORDER BY createdAt DESC LIMIT 200');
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
    await db.run('UPDATE quotes SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/quotes/:id', requireRole('OWNER', 'CASHIER'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM quotes WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Banners API
app.get('/api/banners', async (req, res) => {
  try {
    const db = await getDb();
    const banners = await db.all('SELECT * FROM banners');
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
      'INSERT INTO banners (id, title, subtitle, image, bgColor) VALUES (?, ?, ?, ?, ?)',
      [id, title, subtitle, image, bgColor]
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
      'UPDATE banners SET title = ?, subtitle = ?, image = ?, bgColor = ? WHERE id = ?',
      [title, subtitle, image, bgColor, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/banners/:id', requireRole('OWNER'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM banners WHERE id = ?', [req.params.id]);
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
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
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
