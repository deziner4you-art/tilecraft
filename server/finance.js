import { randomUUID } from 'crypto';

// Phase 4 + SaaS Multi-Tenant: Customer & Supplier Ledgers, Daily Expenses, and Net P&L.
const PARTY_TYPES = ['CUSTOMER', 'SUPPLIER'];
const ENTRY_TYPES = ['CHARGE', 'PAYMENT'];
const METHODS = ['CASH', 'CARD', 'BANK_TRANSFER', 'CREDIT'];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;
const nowIso = () => new Date().toISOString();

export function registerFinanceRoutes(app, getDb, auth) {
  const ownerOnly = [...auth.requireRole('OWNER'), auth.requirePlan('PRO', 'ENTERPRISE')];
  const ownerOrCashier = [...auth.requireRole('OWNER', 'CASHIER'), auth.requirePlan('PRO', 'ENTERPRISE')];
  const handle = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  };

  app.get('/api/parties', ownerOrCashier, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    const where = ['p.storeId = ?'];
    const params = [sid];
    if (req.query.type && PARTY_TYPES.includes(String(req.query.type))) {
      where.push('p.type = ?');
      params.push(req.query.type);
    }
    const q = String(req.query.q || '').trim();
    if (q) {
      where.push('(p.name LIKE ? OR p.phone LIKE ? OR p.company LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    const rows = await db.all(`
      SELECT p.*,
             COALESCE(SUM(CASE WHEN l.entryType = 'CHARGE' THEN l.amount ELSE 0 END), 0) AS totalCharged,
             COALESCE(SUM(CASE WHEN l.entryType = 'PAYMENT' THEN l.amount ELSE 0 END), 0) AS totalPaid,
             COUNT(l.id) AS entryCount
      FROM parties p
      LEFT JOIN ledger_entries l ON l.partyId = p.id AND l.storeId = p.storeId
      WHERE ${where.join(' AND ')}
      GROUP BY p.id
      ORDER BY p.name ASC
    `, params);

    res.json(rows.map((r) => ({
      ...r,
      totalCharged: round(r.totalCharged),
      totalPaid: round(r.totalPaid),
      currentBalance: round(r.openingBalance + r.totalCharged - r.totalPaid),
    })));
  }));

  app.post('/api/parties', ownerOnly, handle(async (req, res) => {
    const { type, name, phone, company, address, openingBalance = 0, note } = req.body;
    if (!PARTY_TYPES.includes(type)) throw new HttpError(400, 'Type must be CUSTOMER or SUPPLIER');
    if (!name || !String(name).trim()) throw new HttpError(400, 'Name is required');
    const db = await getDb();
    const id = randomUUID();
    await db.run(
      `INSERT INTO parties (id, storeId, type, name, phone, company, address, openingBalance, note, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.storeId, type, String(name).trim(), phone || null, company || null, address || null, round(openingBalance), note || null, nowIso()]
    );
    res.status(201).json({ id });
  }));

  app.put('/api/parties/:id', ownerOnly, handle(async (req, res) => {
    const { name, phone, company, address, openingBalance, note } = req.body;
    if (!name || !String(name).trim()) throw new HttpError(400, 'Name is required');
    const db = await getDb();
    await db.run(
      `UPDATE parties SET name = ?, phone = ?, company = ?, address = ?, openingBalance = ?, note = ? WHERE id = ? AND storeId = ?`,
      [String(name).trim(), phone || null, company || null, address || null, round(openingBalance), note || null, req.params.id, req.user.storeId]
    );
    res.json({ success: true });
  }));

  app.delete('/api/parties/:id', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    await db.run('DELETE FROM ledger_entries WHERE partyId = ? AND storeId = ?', [req.params.id, sid]);
    await db.run('DELETE FROM parties WHERE id = ? AND storeId = ?', [req.params.id, sid]);
    res.json({ success: true });
  }));

  app.get('/api/parties/:id/ledger', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    const party = await db.get('SELECT * FROM parties WHERE id = ? AND storeId = ?', [req.params.id, sid]);
    if (!party) throw new HttpError(404, 'Party not found');
    const entries = await db.all(
      'SELECT * FROM ledger_entries WHERE partyId = ? AND storeId = ? ORDER BY entryDate ASC, createdAt ASC',
      [req.params.id, sid]
    );
    let running = round(party.openingBalance);
    const withBalance = entries.map((e) => {
      running = round(running + (e.entryType === 'CHARGE' ? e.amount : -e.amount));
      return { ...e, runningBalance: running };
    });
    res.json({ party: { ...party, currentBalance: running }, entries: withBalance.reverse() });
  }));

  app.post('/api/parties/:id/ledger', ownerOnly, handle(async (req, res) => {
    const { entryType, amount, method = 'CASH', note, entryDate } = req.body;
    if (!ENTRY_TYPES.includes(entryType)) throw new HttpError(400, 'entryType must be CHARGE or PAYMENT');
    const amt = round(amount);
    if (!(amt > 0)) throw new HttpError(400, 'Amount must be greater than zero');
    if (method && !METHODS.includes(method)) throw new HttpError(400, 'Invalid payment method');
    const db = await getDb();
    const sid = req.user.storeId;
    const party = await db.get('SELECT id FROM parties WHERE id = ? AND storeId = ?', [req.params.id, sid]);
    if (!party) throw new HttpError(404, 'Party not found');
    const id = randomUUID();
    const now = nowIso();
    await db.run(
      `INSERT INTO ledger_entries (id, storeId, partyId, entryType, amount, method, referenceId, note, entryDate, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      [id, sid, req.params.id, entryType, amt, method || null, note || null, entryDate || now, now]
    );
    res.status(201).json({ id });
  }));

  app.delete('/api/ledger/:entryId', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    await db.run('DELETE FROM ledger_entries WHERE id = ? AND storeId = ?', [req.params.entryId, req.user.storeId]);
    res.json({ success: true });
  }));

  app.get('/api/expenses', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    const where = ['storeId = ?'];
    const params = [req.user.storeId];
    if (req.query.from) { where.push('expenseDate >= ?'); params.push(req.query.from); }
    if (req.query.to) { where.push('expenseDate < ?'); params.push(req.query.to); }
    if (req.query.category && req.query.category !== 'ALL') {
      where.push('category = ?');
      params.push(req.query.category);
    }
    const rows = await db.all(
      `SELECT * FROM expenses WHERE ${where.join(' AND ')} ORDER BY expenseDate DESC, createdAt DESC LIMIT 300`,
      params
    );
    res.json(rows);
  }));

  app.post('/api/expenses', ownerOnly, handle(async (req, res) => {
    const { category, amount, paymentMethod = 'CASH', note, expenseDate } = req.body;
    if (!category || !String(category).trim()) throw new HttpError(400, 'Category is required');
    const amt = round(amount);
    if (!(amt > 0)) throw new HttpError(400, 'Amount must be greater than zero');
    const db = await getDb();
    const id = randomUUID();
    const now = nowIso();
    await db.run(
      `INSERT INTO expenses (id, storeId, category, amount, paymentMethod, note, expenseDate, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.storeId, String(category).trim(), amt, paymentMethod || 'CASH', note || null, expenseDate || now, now]
    );
    res.status(201).json({ id });
  }));

  app.delete('/api/expenses/:id', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    await db.run('DELETE FROM expenses WHERE id = ? AND storeId = ?', [req.params.id, req.user.storeId]);
    res.json({ success: true });
  }));

  app.get('/api/finance/pnl', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    const sid = req.user.storeId;
    const from = req.query.from || '0000';
    const to = req.query.to || '9999';

    const sales = await db.get(
      `SELECT COUNT(*) AS invoiceCount, COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(discount), 0) AS discounts
       FROM invoices WHERE storeId = ? AND status != 'VOID' AND createdAt >= ? AND createdAt < ?`,
      [sid, from, to]
    );
    const cogsRow = await db.get(
      `SELECT COALESCE(SUM(it.costTotal), 0) AS cogs
       FROM invoice_items it JOIN invoices i ON i.id = it.invoiceId
       WHERE i.storeId = ? AND i.status != 'VOID' AND i.createdAt >= ? AND i.createdAt < ?`,
      [sid, from, to]
    );
    const breakageRow = await db.get(
      `SELECT COALESCE(SUM(
         (ABS(m.boxesDelta) + ABS(m.tilesDelta) * 1.0 / MAX(1, COALESCE(p.tilesPerBox, 1)))
         * COALESCE(NULLIF(b.landedCostPerUnit, 0), p.purchaseCost, 0)
       ), 0) AS loss
       FROM stock_movements m
       LEFT JOIN product_batches b ON b.id = m.batchId
       LEFT JOIN products p ON p.id = m.productId
       WHERE m.storeId = ? AND m.type = 'BREAKAGE' AND m.createdAt >= ? AND m.createdAt < ?`,
      [sid, from, to]
    );
    const expByCategory = await db.all(
      `SELECT category, COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS count
       FROM expenses WHERE storeId = ? AND expenseDate >= ? AND expenseDate < ?
       GROUP BY category ORDER BY amount DESC`,
      [sid, from, to]
    );
    const operatingExpenses = round(expByCategory.reduce((s, r) => s + r.amount, 0));

    const partyBalances = await db.all(`
      SELECT p.type,
             p.openingBalance
             + COALESCE(SUM(CASE WHEN l.entryType = 'CHARGE' THEN l.amount ELSE 0 END), 0)
             - COALESCE(SUM(CASE WHEN l.entryType = 'PAYMENT' THEN l.amount ELSE 0 END), 0) AS bal
      FROM parties p
      LEFT JOIN ledger_entries l ON l.partyId = p.id AND l.storeId = p.storeId
      WHERE p.storeId = ?
      GROUP BY p.id
    `, [sid]);
    const ledgerReceivables = round(partyBalances.filter((r) => r.type === 'CUSTOMER' && r.bal > 0).reduce((s, r) => s + r.bal, 0));
    const payablesTotal = round(partyBalances.filter((r) => r.type === 'SUPPLIER' && r.bal > 0).reduce((s, r) => s + r.bal, 0));

    const walkInUnpaid = await db.get(
      `SELECT COALESCE(SUM(balanceDue), 0) AS amt FROM invoices
       WHERE storeId = ? AND status NOT IN ('VOID', 'PAID') AND balanceDue > 0 AND (partyId IS NULL OR partyId = '')`,
      [sid]
    );

    const revenue = round(sales.revenue);
    const cogs = round(cogsRow.cogs);
    const grossProfit = round(revenue - cogs);
    const breakageLoss = round(breakageRow.loss);
    const netProfit = round(grossProfit - breakageLoss - operatingExpenses);

    res.json({
      invoiceCount: sales.invoiceCount,
      revenue,
      discounts: round(sales.discounts),
      cogs,
      grossProfit,
      breakageLoss,
      operatingExpenses,
      expensesByCategory: expByCategory.map((e) => ({ ...e, amount: round(e.amount) })),
      netProfit,
      receivablesTotal: round(ledgerReceivables + walkInUnpaid.amt),
      payablesTotal,
    });
  }));
}
