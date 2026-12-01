import { randomUUID } from 'crypto';

// Phase 3 + SaaS Multi-Tenant: POS checkout, invoices, payments, voids, sales summary, custom job orders.
const METHODS = ['CASH', 'CARD', 'BANK_TRANSFER'];
const JOB_STATUSES = ['PLACED', 'IN_PRODUCTION', 'QUALITY_CHECK', 'READY', 'DELIVERED', 'CANCELLED'];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;
const nowIso = () => new Date().toISOString();

let queue = Promise.resolve();
function exclusive(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

async function transaction(db, fn) {
  await db.exec('BEGIN IMMEDIATE');
  try {
    const result = await fn();
    await db.exec('COMMIT');
    return result;
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  }
}

async function logMovement(db, m) {
  await db.run(
    `INSERT INTO stock_movements (id, storeId, productId, batchId, warehouseId, type, boxesDelta, tilesDelta, referenceId, note, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), m.storeId, m.productId, m.batchId || null, m.warehouseId || null, m.type, m.boxesDelta || 0, m.tilesDelta || 0, m.referenceId || null, m.note || null, nowIso()]
  );
}

const toTiles = (boxes, loose, tpb) => boxes * tpb + loose;
const fromTiles = (total, tpb) => ({ boxes: Math.floor(total / tpb), loose: total % tpb });

async function getInvoice(db, id, storeId) {
  const invoice = await db.get('SELECT * FROM invoices WHERE id = ? AND storeId = ?', [id, storeId]);
  if (!invoice) return null;
  const items = await db.all('SELECT * FROM invoice_items WHERE invoiceId = ? AND storeId = ?', [id, storeId]);
  const payments = await db.all('SELECT * FROM invoice_payments WHERE invoiceId = ? AND storeId = ? ORDER BY createdAt', [id, storeId]);
  const jobOrders = await db.all('SELECT * FROM custom_job_orders WHERE invoiceId = ? AND storeId = ?', [id, storeId]);
  return { ...invoice, items, payments, jobOrders };
}

function statusFor(total, paid) {
  if (total - paid <= 0.009) return 'PAID';
  return paid > 0 ? 'PARTIAL' : 'UNPAID';
}

export function registerPosRoutes(app, getDb, auth) {
  const staff = [...auth.requireRole('OWNER', 'CASHIER'), auth.requirePlan('PRO', 'ENTERPRISE')];
  const handle = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  };

  app.post('/api/invoices', staff, handle(async (req, res) => {
    const { customerName, customerPhone, partyId, items, discount = 0, payments = [], note } = req.body;
    if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'Add at least one item');
    const sid = req.user.storeId;

    const db = await getDb();
    const invoiceId = await exclusive(() => transaction(db, async () => {
      const id = randomUUID();
      const createdAt = nowIso();
      const next = await db.get('SELECT COALESCE(MAX(invoiceNo), 0) + 1 AS n FROM invoices');
      const invoiceNo = next.n;
      let subtotal = 0;
      const prepared = [];

      for (const raw of items) {
        const product = await db.get('SELECT * FROM products WHERE id = ? AND storeId = ?', [raw.productId, sid]);
        if (!product) throw new HttpError(404, 'A product in the cart no longer exists');
        const mode = product.pricingMode || 'PER_BOX';
        const tpb = Math.max(1, product.tilesPerBox || 1);
        const boxMode = mode === 'PER_BOX';

        let boxes = 0, loose = 0, qty = 0;
        if (boxMode) {
          boxes = Math.floor(Number(raw.boxes) || 0);
          loose = Math.floor(Number(raw.looseTiles) || 0);
          if (boxes < 0 || loose < 0) throw new HttpError(400, `Invalid quantity for ${product.name}`);
          qty = boxes + loose / tpb;
        } else {
          qty = Number(raw.quantity) || 0;
          boxes = qty;
        }
        if (!(qty > 0)) throw new HttpError(400, `Quantity for ${product.name} must be greater than zero`);

        const unitPrice = raw.unitPrice === undefined || raw.unitPrice === '' ? product.boxPrice : Number(raw.unitPrice);
        if (!(unitPrice >= 0)) throw new HttpError(400, `Invalid price for ${product.name}`);
        const lineTotal = round(qty * unitPrice);
        subtotal += lineTotal;

        const line = { id: randomUUID(), product, mode, tpb, boxMode, boxes, loose, qty, unitPrice, lineTotal, batch: null, costTotal: 0, makeToOrder: false, specs: raw.specs || '' };

        if (raw.batchId) {
          const batch = await db.get('SELECT * FROM product_batches WHERE id = ? AND storeId = ?', [raw.batchId, sid]);
          if (!batch || batch.productId !== product.id) throw new HttpError(400, `Invalid batch for ${product.name}`);
          if (boxMode) {
            const have = toTiles(batch.boxesAvailable, batch.looseTiles, tpb) - batch.reservedBoxes * tpb;
            const need = toTiles(boxes, loose, tpb);
            if (need > have) throw new HttpError(400, `Not enough stock for ${product.name} in the selected batch`);
            const left = fromTiles(toTiles(batch.boxesAvailable, batch.looseTiles, tpb) - need, tpb);
            await db.run('UPDATE product_batches SET boxesAvailable = ?, looseTiles = ? WHERE id = ? AND storeId = ?', [left.boxes, left.loose, batch.id, sid]);
          } else {
            if (qty > batch.boxesAvailable - batch.reservedBoxes + 1e-9) throw new HttpError(400, `Not enough stock for ${product.name} in the selected batch`);
            await db.run('UPDATE product_batches SET boxesAvailable = boxesAvailable - ? WHERE id = ? AND storeId = ?', [qty, batch.id, sid]);
          }
          line.batch = batch;
          line.costTotal = round((batch.landedCostPerUnit || product.purchaseCost || 0) * qty);
          await logMovement(db, {
            storeId: sid, productId: product.id, batchId: batch.id, warehouseId: batch.warehouseId, type: 'SALE',
            boxesDelta: -boxes, tilesDelta: boxMode ? -loose : 0, referenceId: id, note: `Invoice #${invoiceNo}`,
          });
        } else if (product.tileType === 'CUSTOMIZED') {
          line.makeToOrder = true;
          line.costTotal = round((product.purchaseCost || 0) * qty);
        } else {
          throw new HttpError(400, `Select a stock batch for ${product.name}`);
        }
        prepared.push(line);
      }

      const disc = round(discount);
      if (disc < 0 || disc > subtotal) throw new HttpError(400, 'Invalid discount');
      const total = round(subtotal - disc);

      let paid = 0;
      for (const p of payments) {
        const amt = round(p.amount);
        if (amt <= 0) continue;
        if (!METHODS.includes(p.method)) throw new HttpError(400, 'Invalid payment method');
        paid += amt;
      }
      paid = round(paid);
      if (paid > total + 0.009) throw new HttpError(400, 'Payment is more than the invoice total');
      const balance = round(total - paid);
      if (balance > 0 && !(customerName && String(customerName).trim())) {
        throw new HttpError(400, 'Customer name is required when there is a balance (credit / udhaar)');
      }
      const used = payments.filter((p) => round(p.amount) > 0).map((p) => p.method);
      const uniq = [...new Set(used)];
      const paymentMethod = uniq.length === 0 ? 'CREDIT' : uniq.length === 1 ? uniq[0] : 'SPLIT';

      await db.run(
        `INSERT INTO invoices (id, storeId, invoiceNo, customerName, customerPhone, partyId, subtotal, discount, total, paidAmount, balanceDue, paymentMethod, status, note, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, sid, invoiceNo, customerName ? String(customerName).trim() : null, customerPhone || null, partyId || null, round(subtotal), disc, total, paid, balance, paymentMethod, statusFor(total, paid), note || null, createdAt]
      );

      if (partyId) {
        await db.run(
          `INSERT INTO ledger_entries (id, storeId, partyId, entryType, amount, method, referenceId, note, entryDate, createdAt)
           VALUES (?, ?, ?, 'CHARGE', ?, ?, ?, ?, ?, ?)`,
          [randomUUID(), sid, partyId, total, paymentMethod, id, `Invoice #${invoiceNo}`, createdAt, createdAt]
        );
        if (paid > 0) {
          await db.run(
            `INSERT INTO ledger_entries (id, storeId, partyId, entryType, amount, method, referenceId, note, entryDate, createdAt)
             VALUES (?, ?, ?, 'PAYMENT', ?, ?, ?, ?, ?, ?)`,
            [randomUUID(), sid, partyId, paid, paymentMethod, id, `Payment on Invoice #${invoiceNo}`, createdAt, createdAt]
          );
        }
      }

      for (const l of prepared) {
        const label = l.batch ? `${l.batch.batchCode || 'Batch'}${l.batch.shadeNo ? ` / Shade ${l.batch.shadeNo}` : ''}` : (l.makeToOrder ? 'Made to order' : null);
        await db.run(
          `INSERT INTO invoice_items (id, storeId, invoiceId, productId, productName, batchId, batchLabel, pricingMode, boxes, looseTiles, quantity, unitPrice, lineTotal, costTotal)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [l.id, sid, id, l.product.id, l.product.name, l.batch ? l.batch.id : null, label, l.mode, l.boxes, l.boxMode ? l.loose : 0, round(l.qty), l.unitPrice, l.lineTotal, l.costTotal]
        );
        if (l.makeToOrder) {
          const ready = new Date(Date.now() + (Number(l.product.leadTimeDays) || 0) * 86400000).toISOString();
          await db.run(
            `INSERT INTO custom_job_orders (id, storeId, invoiceId, invoiceItemId, productId, productName, specs, quantity, status, expectedReadyDate, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PLACED', ?, ?)`,
            [randomUUID(), sid, id, l.id, l.product.id, l.product.name, l.specs, round(l.qty), ready, createdAt]
          );
        }
      }

      for (const p of payments) {
        const amt = round(p.amount);
        if (amt <= 0) continue;
        await db.run('INSERT INTO invoice_payments (id, storeId, invoiceId, method, amount, createdAt) VALUES (?, ?, ?, ?, ?, ?)', [randomUUID(), sid, id, p.method, amt, createdAt]);
      }
      return id;
    }));

    res.status(201).json(await getInvoice(db, invoiceId, sid));
  }));

  app.get('/api/invoices', staff, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    const where = ['i.storeId = ?'];
    const params = [sid];
    const q = String(req.query.q || '').trim();
    if (q) {
      where.push('(CAST(i.invoiceNo AS TEXT) = ? OR i.customerName LIKE ? OR i.customerPhone LIKE ?)');
      params.push(q.replace(/^#?(INV-?)?0*/i, '') || q, `%${q}%`, `%${q}%`);
    }
    if (req.query.from) { where.push('i.createdAt >= ?'); params.push(req.query.from); }
    if (req.query.to) { where.push('i.createdAt < ?'); params.push(req.query.to); }
    if (req.query.unpaid === '1') where.push("i.balanceDue > 0 AND i.status != 'VOID'");
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const rows = await db.all(
      `SELECT i.*, (SELECT COUNT(*) FROM invoice_items WHERE invoiceId = i.id) AS itemCount
       FROM invoices i WHERE ${where.join(' AND ')} ORDER BY i.invoiceNo DESC LIMIT ?`,
      [...params, limit]
    );
    res.json(rows);
  }));

  app.get('/api/invoices/:id', staff, handle(async (req, res) => {
    const inv = await getInvoice(await getDb(), req.params.id, req.user.storeId);
    if (!inv) throw new HttpError(404, 'Invoice not found');
    res.json(inv);
  }));

  app.post('/api/invoices/:id/payments', staff, handle(async (req, res) => {
    const { method, amount } = req.body;
    const amt = round(amount);
    if (!METHODS.includes(method)) throw new HttpError(400, 'Invalid payment method');
    if (!(amt > 0)) throw new HttpError(400, 'Amount must be greater than zero');
    const db = await getDb();
    const sid = req.user.storeId;
    await exclusive(() => transaction(db, async () => {
      const inv = await db.get('SELECT * FROM invoices WHERE id = ? AND storeId = ?', [req.params.id, sid]);
      if (!inv) throw new HttpError(404, 'Invoice not found');
      if (inv.status === 'VOID') throw new HttpError(400, 'Invoice is void');
      if (amt > inv.balanceDue + 0.009) throw new HttpError(400, 'Amount is more than the balance due');
      const paid = round(inv.paidAmount + amt);
      const balance = round(inv.total - paid);
      const paidAt = nowIso();
      await db.run('INSERT INTO invoice_payments (id, storeId, invoiceId, method, amount, createdAt) VALUES (?, ?, ?, ?, ?, ?)', [randomUUID(), sid, inv.id, method, amt, paidAt]);
      await db.run('UPDATE invoices SET paidAmount = ?, balanceDue = ?, status = ? WHERE id = ? AND storeId = ?', [paid, balance, statusFor(inv.total, paid), inv.id, sid]);
      if (inv.partyId) {
        await db.run(
          `INSERT INTO ledger_entries (id, storeId, partyId, entryType, amount, method, referenceId, note, entryDate, createdAt)
           VALUES (?, ?, ?, 'PAYMENT', ?, ?, ?, ?, ?, ?)`,
          [randomUUID(), sid, inv.partyId, amt, method, inv.id, `Payment collected on Invoice #${inv.invoiceNo}`, paidAt, paidAt]
        );
      }
    }));
    res.json(await getInvoice(db, req.params.id, sid));
  }));

  app.post('/api/invoices/:id/void', staff, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    await exclusive(() => transaction(db, async () => {
      const inv = await db.get('SELECT * FROM invoices WHERE id = ? AND storeId = ?', [req.params.id, sid]);
      if (!inv) throw new HttpError(404, 'Invoice not found');
      if (inv.status === 'VOID') throw new HttpError(400, 'Invoice is already void');
      const items = await db.all('SELECT * FROM invoice_items WHERE invoiceId = ? AND storeId = ?', [inv.id, sid]);
      for (const it of items) {
        if (!it.batchId) continue;
        const batch = await db.get('SELECT * FROM product_batches WHERE id = ? AND storeId = ?', [it.batchId, sid]);
        if (!batch) continue;
        const product = await db.get('SELECT tilesPerBox FROM products WHERE id = ? AND storeId = ?', [it.productId, sid]);
        const tpb = Math.max(1, (product && product.tilesPerBox) || 1);
        if (it.pricingMode === 'PER_BOX') {
          const total = toTiles(batch.boxesAvailable, batch.looseTiles, tpb) + toTiles(it.boxes, it.looseTiles, tpb);
          const n = fromTiles(total, tpb);
          await db.run('UPDATE product_batches SET boxesAvailable = ?, looseTiles = ? WHERE id = ? AND storeId = ?', [n.boxes, n.loose, batch.id, sid]);
        } else {
          await db.run('UPDATE product_batches SET boxesAvailable = boxesAvailable + ? WHERE id = ? AND storeId = ?', [it.quantity, batch.id, sid]);
        }
        await logMovement(db, {
          storeId: sid, productId: it.productId, batchId: batch.id, warehouseId: batch.warehouseId, type: 'RETURN',
          boxesDelta: it.boxes, tilesDelta: it.pricingMode === 'PER_BOX' ? it.looseTiles : 0, referenceId: inv.id, note: `Void invoice #${inv.invoiceNo}`,
        });
      }
      await db.run("UPDATE custom_job_orders SET status = 'CANCELLED' WHERE invoiceId = ? AND storeId = ? AND status != 'DELIVERED'", [inv.id, sid]);
      if (inv.partyId) {
        await db.run('DELETE FROM ledger_entries WHERE referenceId = ? AND storeId = ?', [inv.id, sid]);
      }
      await db.run("UPDATE invoices SET status = 'VOID', note = COALESCE(note || ' | ', '') || ? WHERE id = ? AND storeId = ?", [`Voided: ${req.body.reason || 'no reason given'}`, inv.id, sid]);
    }));
    res.json(await getInvoice(db, req.params.id, sid));
  }));

  app.get('/api/sales/summary', staff, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    const from = req.query.from || '0000';
    const to = req.query.to || '9999';
    const sales = await db.get(
      `SELECT COUNT(*) AS invoiceCount, COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(discount), 0) AS discounts
       FROM invoices WHERE storeId = ? AND status != 'VOID' AND createdAt >= ? AND createdAt < ?`, [sid, from, to]);
    const profit = await db.get(
      `SELECT COALESCE(SUM(it.lineTotal - it.costTotal), 0) AS grossProfit
       FROM invoice_items it JOIN invoices i ON i.id = it.invoiceId
       WHERE i.storeId = ? AND i.status != 'VOID' AND i.createdAt >= ? AND i.createdAt < ?`, [sid, from, to]);
    const collected = await db.all(
      `SELECT p.method, COALESCE(SUM(p.amount), 0) AS amount
       FROM invoice_payments p JOIN invoices i ON i.id = p.invoiceId
       WHERE i.storeId = ? AND i.status != 'VOID' AND p.createdAt >= ? AND p.createdAt < ? GROUP BY p.method`, [sid, from, to]);
    const outstanding = await db.get("SELECT COALESCE(SUM(balanceDue), 0) AS amount, COUNT(*) AS c FROM invoices WHERE storeId = ? AND status NOT IN ('VOID', 'PAID') AND balanceDue > 0", [sid]);
    const top = await db.all(
      `SELECT it.productName AS name, SUM(it.lineTotal) AS revenue, SUM(it.quantity) AS quantity
       FROM invoice_items it JOIN invoices i ON i.id = it.invoiceId
       WHERE i.storeId = ? AND i.status != 'VOID' AND i.createdAt >= ? AND i.createdAt < ?
       GROUP BY it.productName ORDER BY revenue DESC LIMIT 5`, [sid, from, to]);
    res.json({
      ...sales,
      grossProfit: round(profit.grossProfit),
      collected,
      collectedTotal: round(collected.reduce((s, c) => s + c.amount, 0)),
      outstanding: round(outstanding.amount),
      outstandingCount: outstanding.c,
      topProducts: top,
    });
  }));

  app.get('/api/job-orders', staff, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    const active = req.query.active === '1';
    const rows = await db.all(
      `SELECT j.*, i.invoiceNo, i.customerName, i.customerPhone, i.paidAmount, i.total AS invoiceTotal, i.balanceDue
       FROM custom_job_orders j JOIN invoices i ON i.id = j.invoiceId
       WHERE j.storeId = ? ${active ? "AND j.status NOT IN ('DELIVERED', 'CANCELLED')" : ''}
       ORDER BY j.createdAt DESC LIMIT 200`,
      [sid]
    );
    res.json(rows);
  }));

  app.put('/api/job-orders/:id', staff, handle(async (req, res) => {
    const { status } = req.body;
    if (!JOB_STATUSES.includes(status)) throw new HttpError(400, 'Invalid status');
    const db = await getDb();
    await db.run('UPDATE custom_job_orders SET status = ? WHERE id = ? AND storeId = ?', [status, req.params.id, req.user.storeId]);
    res.json({ success: true });
  }));
}
