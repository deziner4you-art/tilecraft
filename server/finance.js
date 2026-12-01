import { randomUUID } from 'crypto';

// Phase 4: Customer & Supplier Ledgers, Daily Shop Expenses, and Net Profit & Loss (P&L).
const PARTY_TYPES = ['CUSTOMER', 'SUPPLIER'];
const ENTRY_TYPES = ['CHARGE', 'PAYMENT']; // CHARGE increases balance (sale/bill), PAYMENT decreases balance
const METHODS = ['CASH', 'CARD', 'BANK_TRANSFER', 'CREDIT'];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;
const nowIso = () => new Date().toISOString();

export function registerFinanceRoutes(app, getDb, auth) {
  const ownerOnly = auth.requireRole('OWNER');
  const ownerOrCashier = auth.requireRole('OWNER', 'CASHIER');
  const handle = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  };

  // ---- Parties (Customers & Suppliers) -----------------------------------
  app.get('/api/parties', ownerOrCashier, handle(async (req, res) => {
    const db = await getDb();
    const where = [];
    const params = [];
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
      LEFT JOIN ledger_entries l ON l.partyId = p.id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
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
      `INSERT INTO parties (id, type, name, phone, company, address, openingBalance, note, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, type, String(name).trim(), phone || null, company || null, address || null, round(openingBalance), note || null, nowIso()]
    );
    res.status(201).json({ id });
  }));

  app.put('/api/parties/:id', ownerOnly, handle(async (req, res) => {
    const { name, phone, company, address, openingBalance, note } = req.body;
    if (!name || !String(name).trim()) throw new HttpError(400, 'Name is required');
    const db = await getDb();
    await db.run(
      `UPDATE parties SET name = ?, phone = ?, company = ?, address = ?, openingBalance = ?, note = ? WHERE id = ?`,
      [String(name).trim(), phone || null, company || null, address || null, round(openingBalance), note || null, req.params.id]
    );
    res.json({ success: true });
  }));

  app.delete('/api/parties/:id', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    await db.run('DELETE FROM ledger_entries WHERE partyId = ?', [req.params.id]);
    await db.run('DELETE FROM parties WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  }));

  // ---- Ledger Entries & Statement ----------------------------------------
  app.get('/api/parties/:id/ledger', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    const party = await db.get('SELECT * FROM parties WHERE id = ?', [req.params.id]);
    if (!party) throw new HttpError(404, 'Party not found');
    const entries = await db.all(
      'SELECT * FROM ledger_entries WHERE partyId = ? ORDER BY entryDate ASC, createdAt ASC',
      [req.params.id]
    );
    let running = round(party.openingBalance);
    const withBalance = entries.map((e) => {
      running = round(running + (e.entryType === 'CHARGE' ? e.amount : -e.amount));
      return { ...e, runningBalance: running };
    });
    res.json({
      party: { ...party, currentBalance: running },
      entries: withBalance.reverse(), // newest first for display
    });
  }));

  app.post('/api/parties/:id/ledger', ownerOnly, handle(async (req, res) => {
    const { entryType, amount, method = 'CASH', note, entryDate } = req.body;
    if (!ENTRY_TYPES.includes(entryType)) throw new HttpError(400, 'entryType must be CHARGE or PAYMENT');
    const amt = round(amount);
    if (!(amt > 0)) throw new HttpError(400, 'Amount must be greater than zero');
    if (method && !METHODS.includes(method)) throw new HttpError(400, 'Invalid payment method');
    const db = await getDb();
    const party = await db.get('SELECT id FROM parties WHERE id = ?', [req.params.id]);
    if (!party) throw new HttpError(404, 'Party not found');
    const id = randomUUID();
    const now = nowIso();
    await db.run(
      `INSERT INTO ledger_entries (id, partyId, entryType, amount, method, referenceId, note, entryDate, createdAt)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      [id, req.params.id, entryType, amt, method || null, note || null, entryDate || now, now]
    );
    res.status(201).json({ id });
  }));

  app.delete('/api/ledger/:entryId', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    await db.run('DELETE FROM ledger_entries WHERE id = ?', [req.params.entryId]);
    res.json({ success: true });
  }));

  // ---- Daily Shop Expenses -----------------------------------------------
  app.get('/api/expenses', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    const where = [];
    const params = [];
    if (req.query.from) { where.push('expenseDate >= ?'); params.push(req.query.from); }
    if (req.query.to) { where.push('expenseDate < ?'); params.push(req.query.to); }
    if (req.query.category && req.query.category !== 'ALL') {
      where.push('category = ?');
      params.push(req.query.category);
    }
    const rows = await db.all(
      `SELECT * FROM expenses ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY expenseDate DESC, createdAt DESC LIMIT 300`,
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
      `INSERT INTO expenses (id, category, amount, paymentMethod, note, expenseDate, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, String(category).trim(), amt, paymentMethod || 'CASH', note || null, expenseDate || now, now]
    );
    res.status(201).json({ id });
  }));

  app.delete('/api/expenses/:id', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    await db.run('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  }));

  // ---- Net Profit & Loss (P&L) Dashboard ---------------------------------
  app.get('/api/finance/pnl', ownerOnly, handle(async (req, res) => {
    const db = await getDb();
    const from = req.query.from || '0000';
    const to = req.query.to || '9999';

    const sales = await db.get(
      `SELECT COUNT(*) AS invoiceCount, COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(discount), 0) AS discounts
       FROM invoices WHERE status != 'VOID' AND createdAt >= ? AND createdAt < ?`,
      [from, to]
    );

    const cogsRow = await db.get(
      `SELECT COALESCE(SUM(it.costTotal), 0) AS cogs
       FROM invoice_items it JOIN invoices i ON i.id = it.invoiceId
       WHERE i.status != 'VOID' AND i.createdAt >= ? AND i.createdAt < ?`,
      [from, to]
    );

    // Breakage loss from stock_movements in date range
    const breakageRow = await db.get(
      `SELECT COALESCE(SUM(
         (ABS(m.boxesDelta) + ABS(m.tilesDelta) * 1.0 / MAX(1, COALESCE(p.tilesPerBox, 1)))
         * COALESCE(NULLIF(b.landedCostPerUnit, 0), p.purchaseCost, 0)
       ), 0) AS loss
       FROM stock_movements m
       LEFT JOIN product_batches b ON b.id = m.batchId
       LEFT JOIN products p ON p.id = m.productId
       WHERE m.type = 'BREAKAGE' AND m.createdAt >= ? AND m.createdAt < ?`,
      [from, to]
    );

    const expByCategory = await db.all(
      `SELECT category, COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS count
       FROM expenses WHERE expenseDate >= ? AND expenseDate < ?
       GROUP BY category ORDER BY amount DESC`,
      [from, to]
    );
    const operatingExpenses = round(expByCategory.reduce((s, r) => s + r.amount, 0));

    // All-time party balances (receivables from customers vs payables to suppliers)
    const partyBalances = await db.all(`
      SELECT p.type,
             p.openingBalance
             + COALESCE(SUM(CASE WHEN l.entryType = 'CHARGE' THEN l.amount ELSE 0 END), 0)
             - COALESCE(SUM(CASE WHEN l.entryType = 'PAYMENT' THEN l.amount ELSE 0 END), 0) AS bal
      FROM parties p
      LEFT JOIN ledger_entries l ON l.partyId = p.id
      GROUP BY p.id
    `);
    const ledgerReceivables = round(partyBalances.filter((r) => r.type === 'CUSTOMER' && r.bal > 0).reduce((s, r) => s + r.bal, 0));
    const payablesTotal = round(partyBalances.filter((r) => r.type === 'SUPPLIER' && r.bal > 0).reduce((s, r) => s + r.bal, 0));

    // Unlinked walk-in invoice balances (so receivables reflect both ledger & walk-in udhaar)
    const walkInUnpaid = await db.get(
      `SELECT COALESCE(SUM(balanceDue), 0) AS amt FROM invoices
       WHERE status NOT IN ('VOID', 'PAID') AND balanceDue > 0 AND (partyId IS NULL OR partyId = '')`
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
