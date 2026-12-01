import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHmac } from 'crypto';

// Phase 5 + SaaS Multi-Tenant Auth, RBAC, Plan Gating, Super Admin & B2B Portal.
export const ROLES = ['SUPER_ADMIN', 'OWNER', 'CASHIER', 'GODOWN_MANAGER', 'B2B_DEALER'];
export const SHOP_ROLES = ['OWNER', 'CASHIER', 'GODOWN_MANAGER', 'B2B_DEALER'];
export const PLAN_TIERS = ['STARTER', 'PRO', 'ENTERPRISE'];
const B2B_STATUSES = ['PENDING', 'APPROVED', 'DISPATCHED', 'REJECTED'];

let cachedSecret = null;

async function getSecret(getDb) {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (cachedSecret) return cachedSecret;
  const db = await getDb();
  const row = await db.get("SELECT value FROM settings WHERE key = '_auth_secret'");
  if (row && row.value) {
    cachedSecret = row.value;
    return cachedSecret;
  }
  const secret = randomBytes(32).toString('hex');
  await db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('_auth_secret', ?)", [secret]);
  cachedSecret = secret;
  return cachedSecret;
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = scryptSync(String(password), salt, 32);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return timingSafeEqual(derived, storedBuf);
}

function signToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function normalizeSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export async function ensureDefaultStoreAndOwner(getDb) {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.run(
    "INSERT OR IGNORE INTO stores (id, name, slug, planTier, isActive, ownerName, createdAt) VALUES ('default-store', 'TileCraft Pro', 'default', 'ENTERPRISE', 1, 'Shop Owner', ?)",
    [now]
  );
  // Upgrade existing default-store from PRO to ENTERPRISE if never modified so demo has all features
  await db.run("UPDATE stores SET planTier = 'ENTERPRISE' WHERE id = 'default-store' AND ownerName IS NULL");

  const owner = await db.get("SELECT id FROM users WHERE role = 'OWNER' AND storeId = 'default-store' LIMIT 1");
  if (!owner) {
    await db.run(
      `INSERT OR IGNORE INTO users (id, storeId, name, username, phone, passwordHash, role, isActive, createdAt)
       VALUES (?, 'default-store', 'Shop Owner', 'admin', '', ?, 'OWNER', 1, ?)`,
      [randomUUID(), hashPassword('admin123'), now]
    );
  }

  const superAdmin = await db.get("SELECT id FROM users WHERE role = 'SUPER_ADMIN' LIMIT 1");
  if (!superAdmin) {
    await db.run(
      `INSERT OR IGNORE INTO users (id, storeId, name, username, phone, passwordHash, role, isActive, createdAt)
       VALUES (?, 'default-store', 'Platform Super Admin', 'superadmin', '', ?, 'SUPER_ADMIN', 1, ?)`,
      [randomUUID(), hashPassword('super123'), now]
    );
  }
}

// Helper to resolve public storefront (?store=<slug>, defaults to 'default-store')
export async function resolvePublicStore(getDb, req) {
  const db = await getDb();
  const slug = normalizeSlug(req.query.store || req.headers['x-store-slug'] || '');
  const store = slug
    ? await db.get('SELECT * FROM stores WHERE slug = ?', [slug])
    : await db.get("SELECT * FROM stores WHERE id = 'default-store'");
  if (!store) return { error: 'Store not found', status: 404 };
  if (!store.isActive) return { error: 'This store is currently suspended', status: 403 };
  if (store.expiresAt && new Date(store.expiresAt) < new Date()) {
    return { error: 'This store subscription has expired', status: 403 };
  }
  return { store };
}

export function createAuthMiddleware(getDb) {
  const requireAuth = async (req, res, next) => {
    const hdr = req.headers.authorization || '';
    const token = hdr.startsWith('Bearer ') ? hdr.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    try {
      const secret = await getSecret(getDb);
      const payload = verifyToken(token, secret);
      if (!payload) return res.status(401).json({ error: 'Invalid or expired session' });
      const db = await getDb();
      const user = await db.get(
        `SELECT u.id, u.storeId, u.name, u.username, u.phone, u.role, u.isActive,
                s.name AS storeName, s.slug AS storeSlug, s.planTier, s.isActive AS storeActive, s.expiresAt AS storeExpiresAt
         FROM users u
         LEFT JOIN stores s ON s.id = u.storeId
         WHERE u.id = ?`,
        [payload.id]
      );
      if (!user || !user.isActive) return res.status(401).json({ error: 'Account disabled or not found' });
      if (user.role !== 'SUPER_ADMIN') {
        if (!user.storeActive) return res.status(403).json({ error: 'Your store account is suspended. Please contact support.' });
        if (user.storeExpiresAt && new Date(user.storeExpiresAt) < new Date()) {
          return res.status(403).json({ error: 'Your subscription has expired. Please renew your plan.' });
        }
      }
      req.user = user;
      next();
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };

  const requireRole = (...roles) => [
    requireAuth,
    (req, res, next) => {
      if (req.user.role === 'SUPER_ADMIN' && roles.includes('SUPER_ADMIN')) return next();
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have permission for this action' });
      }
      next();
    },
  ];

  const requirePlan = (...plans) => (req, res, next) => {
    if (req.user.role === 'SUPER_ADMIN') return next();
    if (!plans.includes(req.user.planTier || 'STARTER')) {
      return res.status(403).json({
        error: `This feature requires the ${plans[0]} plan (your current plan is ${req.user.planTier || 'STARTER'}).`,
      });
    }
    next();
  };

  return { requireAuth, requireRole, requirePlan };
}

async function provisionStore(db, { name, slug, planTier, ownerName, ownerPhone, username, password, expiresAt }) {
  const cleanSlug = normalizeSlug(slug || name);
  if (!cleanSlug || cleanSlug.length < 2) throw new Error('Shop URL slug must be at least 2 letters/numbers');
  if (!PLAN_TIERS.includes(planTier)) throw new Error('Invalid plan tier');
  const existingSlug = await db.get('SELECT id FROM stores WHERE slug = ?', [cleanSlug]);
  if (existingSlug) throw new Error('This shop URL slug is already taken');
  const cleanUsername = String(username || '').trim().toLowerCase();
  if (!cleanUsername || !password) throw new Error('Owner username and password are required');
  const existingUser = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', [cleanUsername]);
  if (existingUser) throw new Error('Username is already taken');

  const storeId = randomUUID();
  const userId = randomUUID();
  const whId = randomUUID();
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO stores (id, name, slug, planTier, isActive, expiresAt, ownerName, ownerPhone, createdAt)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    [storeId, String(name).trim(), cleanSlug, planTier, expiresAt || null, ownerName || null, ownerPhone || null, now]
  );
  await db.run(
    `INSERT INTO users (id, storeId, name, username, phone, passwordHash, role, isActive, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, 'OWNER', 1, ?)`,
    [userId, storeId, String(ownerName || name).trim(), cleanUsername, ownerPhone || null, hashPassword(password), now]
  );
  await db.run(
    'INSERT INTO warehouses (id, storeId, name, location) VALUES (?, ?, ?, ?)',
    [whId, storeId, 'Main Showroom', '']
  );
  await db.run(
    'INSERT OR REPLACE INTO store_settings (storeId, key, value) VALUES (?, ?, ?)',
    [storeId, 'shopName', String(name).trim()]
  );
  if (ownerPhone) {
    await db.run(
      'INSERT OR REPLACE INTO store_settings (storeId, key, value) VALUES (?, ?, ?)',
      [storeId, 'whatsappNumber', String(ownerPhone).replace(/\D/g, '')]
    );
  }
  return { storeId, userId, slug: cleanSlug };
}

export function registerAuthAndB2BRoutes(app, getDb, { requireAuth, requireRole, requirePlan }) {
  // ---- Login ----
  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });
    try {
      await ensureDefaultStoreAndOwner(getDb);
      const db = await getDb();
      const user = await db.get(
        `SELECT u.*, s.name AS storeName, s.slug AS storeSlug, s.planTier, s.isActive AS storeActive, s.expiresAt AS storeExpiresAt
         FROM users u
         LEFT JOIN stores s ON s.id = u.storeId
         WHERE LOWER(u.username) = LOWER(?)`,
        [String(username).trim()]
      );
      if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }
      if (user.role !== 'SUPER_ADMIN') {
        if (!user.storeActive) return res.status(403).json({ error: 'Your store is suspended. Please contact support.' });
        if (user.storeExpiresAt && new Date(user.storeExpiresAt) < new Date()) {
          return res.status(403).json({ error: 'Your subscription has expired. Please renew your plan.' });
        }
      }
      const secret = await getSecret(getDb);
      const token = signToken({ id: user.id, role: user.role, storeId: user.storeId, exp: Date.now() + 7 * 86400000 }, secret);
      res.json({
        token,
        user: {
          id: user.id, storeId: user.storeId, name: user.name, username: user.username,
          phone: user.phone, role: user.role,
          storeName: user.storeName, storeSlug: user.storeSlug,
          planTier: user.planTier, storeExpiresAt: user.storeExpiresAt,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ---- Self-Service Shop Signup (14-Day Free Trial) ----
  app.post('/api/auth/register-shop', async (req, res) => {
    const { shopName, slug, ownerName, phone, username, password, planTier = 'PRO' } = req.body || {};
    if (!shopName || !username || !password) {
      return res.status(400).json({ error: 'Shop name, username and password are required' });
    }
    try {
      await ensureDefaultStoreAndOwner(getDb);
      const db = await getDb();
      const trialExpiry = new Date(Date.now() + 14 * 86400000).toISOString();
      const tier = PLAN_TIERS.includes(planTier) ? planTier : 'PRO';
      const created = await provisionStore(db, {
        name: shopName, slug, planTier: tier, ownerName: ownerName || shopName,
        ownerPhone: phone, username, password, expiresAt: trialExpiry,
      });
      const secret = await getSecret(getDb);
      const token = signToken({ id: created.userId, role: 'OWNER', storeId: created.storeId, exp: Date.now() + 7 * 86400000 }, secret);
      res.status(201).json({
        token,
        user: {
          id: created.userId, storeId: created.storeId, name: ownerName || shopName,
          username: String(username).trim().toLowerCase(), phone: phone || '',
          role: 'OWNER', storeName: shopName, storeSlug: created.slug,
          planTier: tier, storeExpiresAt: trialExpiry,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // ---- Super Admin SaaS Control Panel ----
  app.get('/api/super/stores', requireRole('SUPER_ADMIN'), async (req, res) => {
    try {
      const db = await getDb();
      const stores = await db.all(`
        SELECT s.*,
               (SELECT COUNT(*) FROM users u WHERE u.storeId = s.id AND u.role != 'SUPER_ADMIN') AS userCount,
               (SELECT COUNT(*) FROM products p WHERE p.storeId = s.id) AS productCount,
               (SELECT COUNT(*) FROM invoices i WHERE i.storeId = s.id AND i.status != 'VOID') AS invoiceCount,
               (SELECT COALESCE(SUM(i.total), 0) FROM invoices i WHERE i.storeId = s.id AND i.status != 'VOID') AS totalRevenue
        FROM stores s
        ORDER BY s.createdAt DESC
      `);
      res.json(stores);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/super/stores', requireRole('SUPER_ADMIN'), async (req, res) => {
    const { name, slug, planTier = 'PRO', ownerName, ownerPhone, username, password, trialDays } = req.body || {};
    if (!name || !username || !password) return res.status(400).json({ error: 'Shop name, owner username and password are required' });
    try {
      const db = await getDb();
      const expiresAt = Number(trialDays) > 0 ? new Date(Date.now() + Number(trialDays) * 86400000).toISOString() : null;
      const created = await provisionStore(db, { name, slug, planTier, ownerName, ownerPhone, username, password, expiresAt });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put('/api/super/stores/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
    const { name, planTier, isActive, expiresAt } = req.body || {};
    try {
      const db = await getDb();
      const s = await db.get('SELECT * FROM stores WHERE id = ?', [req.params.id]);
      if (!s) return res.status(404).json({ error: 'Store not found' });
      const nextPlan = planTier && PLAN_TIERS.includes(planTier) ? planTier : s.planTier;
      const nextActive = isActive === undefined ? s.isActive : (isActive ? 1 : 0);
      const nextExpiry = expiresAt === undefined ? s.expiresAt : (expiresAt || null);
      await db.run(
        'UPDATE stores SET name = ?, planTier = ?, isActive = ?, expiresAt = ? WHERE id = ?',
        [name ? String(name).trim() : s.name, nextPlan, nextActive, nextExpiry, req.params.id]
      );
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/super/stores/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
    if (req.params.id === 'default-store') return res.status(400).json({ error: 'Cannot delete the default store' });
    try {
      const db = await getDb();
      const tables = [
        'b2b_orders', 'expenses', 'ledger_entries', 'parties', 'custom_job_orders',
        'invoice_payments', 'invoice_items', 'invoices', 'quotes', 'stock_movements',
        'product_batches', 'warehouses', 'banners', 'products', 'store_settings', 'users',
      ];
      for (const t of tables) {
        await db.run(`DELETE FROM ${t} WHERE storeId = ?`, [req.params.id]);
      }
      await db.run('DELETE FROM stores WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ---- Staff & B2B Dealer User Management (OWNER only, ENTERPRISE plan) ----
  app.get('/api/users', requireRole('OWNER'), requirePlan('ENTERPRISE'), async (req, res) => {
    try {
      const db = await getDb();
      const rows = await db.all(
        "SELECT id, storeId, name, username, phone, role, isActive, createdAt FROM users WHERE storeId = ? AND role != 'SUPER_ADMIN' ORDER BY createdAt ASC",
        [req.user.storeId]
      );
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/users', requireRole('OWNER'), requirePlan('ENTERPRISE'), async (req, res) => {
    const { name, username, phone, password, role } = req.body || {};
    if (!name || !username || !password) return res.status(400).json({ error: 'Name, username and password are required' });
    if (!SHOP_ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
    try {
      const db = await getDb();
      const id = randomUUID();
      await db.run(
        `INSERT INTO users (id, storeId, name, username, phone, passwordHash, role, isActive, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [id, req.user.storeId, String(name).trim(), String(username).trim().toLowerCase(), phone || null, hashPassword(password), role, new Date().toISOString()]
      );
      res.status(201).json({ id });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: 'Username already exists' });
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/users/:id', requireRole('OWNER'), requirePlan('ENTERPRISE'), async (req, res) => {
    const { name, phone, role, isActive, password } = req.body || {};
    try {
      const db = await getDb();
      const existing = await db.get('SELECT * FROM users WHERE id = ? AND storeId = ?', [req.params.id, req.user.storeId]);
      if (!existing) return res.status(404).json({ error: 'User not found' });
      const nextRole = role && SHOP_ROLES.includes(role) ? role : existing.role;
      const nextActive = isActive === undefined ? existing.isActive : (isActive ? 1 : 0);
      if (existing.id === req.user.id && (!nextActive || nextRole !== 'OWNER')) {
        return res.status(400).json({ error: 'Cannot disable or demote your own Owner account' });
      }
      const nextHash = password ? hashPassword(password) : existing.passwordHash;
      await db.run(
        'UPDATE users SET name = ?, phone = ?, role = ?, isActive = ?, passwordHash = ? WHERE id = ? AND storeId = ?',
        [name ? String(name).trim() : existing.name, phone ?? existing.phone, nextRole, nextActive, nextHash, req.params.id, req.user.storeId]
      );
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/users/:id', requireRole('OWNER'), requirePlan('ENTERPRISE'), async (req, res) => {
    if (req.params.id === req.user.id) return res.status(400).json({ error: 'Cannot delete your own account' });
    try {
      const db = await getDb();
      await db.run('DELETE FROM users WHERE id = ? AND storeId = ?', [req.params.id, req.user.storeId]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ---- B2B Dealer Portal (ENTERPRISE plan, tenant-scoped) ----
  app.get('/api/b2b/catalog', requireRole('B2B_DEALER', 'OWNER'), requirePlan('ENTERPRISE'), async (req, res) => {
    try {
      const db = await getDb();
      const rows = await db.all(`
        SELECT p.id, p.name, p.sku, p.category, p.tileType, p.pricingMode, p.brandName, p.originCountry,
               p.tileWidth, p.tileHeight, p.tilesPerBox, p.boxPrice, p.wholesalePrice, p.leadTimeDays, p.imageUrl,
               COALESCE(SUM(b.boxesAvailable - b.reservedBoxes), 0) AS availableBoxes
        FROM products p
        LEFT JOIN product_batches b ON b.productId = p.id AND b.storeId = p.storeId
        WHERE p.storeId = ?
        GROUP BY p.id
        ORDER BY p.name ASC
      `, [req.user.storeId]);
      res.json(rows.map((r) => ({
        ...r,
        dealerRate: r.wholesalePrice > 0 ? r.wholesalePrice : r.boxPrice,
      })));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/b2b/orders', requireRole('B2B_DEALER', 'OWNER'), requirePlan('ENTERPRISE'), async (req, res) => {
    const { items, note } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Add at least one tile to your order' });
    try {
      const db = await getDb();
      const total = Math.round(items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0));
      const id = randomUUID();
      await db.run(
        `INSERT INTO b2b_orders (id, storeId, dealerId, dealerName, dealerPhone, itemsJson, total, note, status, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
        [id, req.user.storeId, req.user.id, req.user.name, req.user.phone || '', JSON.stringify(items), total, note || null, new Date().toISOString()]
      );
      res.status(201).json({ id });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/b2b/orders', requireRole('B2B_DEALER', 'OWNER', 'CASHIER'), requirePlan('ENTERPRISE'), async (req, res) => {
    try {
      const db = await getDb();
      const rows = req.user.role === 'B2B_DEALER'
        ? await db.all('SELECT * FROM b2b_orders WHERE storeId = ? AND dealerId = ? ORDER BY createdAt DESC LIMIT 100', [req.user.storeId, req.user.id])
        : await db.all('SELECT * FROM b2b_orders WHERE storeId = ? ORDER BY createdAt DESC LIMIT 200', [req.user.storeId]);
      res.json(rows.map((r) => ({ ...r, items: JSON.parse(r.itemsJson), itemsJson: undefined })));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/b2b/orders/:id', requireRole('OWNER', 'CASHIER'), requirePlan('ENTERPRISE'), async (req, res) => {
    const { status } = req.body || {};
    if (!B2B_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
    try {
      const db = await getDb();
      await db.run('UPDATE b2b_orders SET status = ? WHERE id = ? AND storeId = ?', [status, req.params.id, req.user.storeId]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
