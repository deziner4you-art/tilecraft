import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHmac } from 'crypto';

// Phase 5: Authentication (scrypt + HMAC-SHA256 tokens), Role-Based Access Control, and B2B Dealer Portal.
export const ROLES = ['OWNER', 'CASHIER', 'GODOWN_MANAGER', 'B2B_DEALER'];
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

export async function ensureDefaultStoreAndOwner(getDb) {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.run(
    "INSERT OR IGNORE INTO stores (id, name, slug, planTier, createdAt) VALUES ('default-store', 'TileCraft Pro', 'default', 'PRO', ?)",
    [now]
  );
  const count = await db.get('SELECT COUNT(*) AS c FROM users');
  if (count.c === 0) {
    await db.run(
      `INSERT INTO users (id, storeId, name, username, phone, passwordHash, role, isActive, createdAt)
       VALUES (?, 'default-store', 'Shop Owner', 'admin', '', ?, 'OWNER', 1, ?)`,
      [randomUUID(), hashPassword('admin123'), now]
    );
  }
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
      const user = await db.get('SELECT id, storeId, name, username, phone, role, isActive FROM users WHERE id = ?', [payload.id]);
      if (!user || !user.isActive) return res.status(401).json({ error: 'Account disabled or not found' });
      req.user = user;
      next();
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };

  const requireRole = (...roles) => [
    requireAuth,
    (req, res, next) => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have permission for this action' });
      }
      next();
    },
  ];

  return { requireAuth, requireRole };
}

export function registerAuthAndB2BRoutes(app, getDb, { requireAuth, requireRole }) {
  // ---- Auth ----
  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });
    try {
      await ensureDefaultStoreAndOwner(getDb);
      const db = await getDb();
      const user = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [String(username).trim()]);
      if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }
      const secret = await getSecret(getDb);
      const token = signToken({ id: user.id, role: user.role, exp: Date.now() + 7 * 86400000 }, secret);
      res.json({
        token,
        user: { id: user.id, storeId: user.storeId, name: user.name, username: user.username, phone: user.phone, role: user.role },
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // ---- Staff & B2B Dealer User Management (OWNER only) ----
  app.get('/api/users', requireRole('OWNER'), async (req, res) => {
    try {
      const db = await getDb();
      const rows = await db.all('SELECT id, storeId, name, username, phone, role, isActive, createdAt FROM users ORDER BY createdAt ASC');
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/users', requireRole('OWNER'), async (req, res) => {
    const { name, username, phone, password, role } = req.body || {};
    if (!name || !username || !password) return res.status(400).json({ error: 'Name, username and password are required' });
    if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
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

  app.put('/api/users/:id', requireRole('OWNER'), async (req, res) => {
    const { name, phone, role, isActive, password } = req.body || {};
    try {
      const db = await getDb();
      const existing = await db.get('SELECT * FROM users WHERE id = ?', [req.params.id]);
      if (!existing) return res.status(404).json({ error: 'User not found' });
      const nextRole = role && ROLES.includes(role) ? role : existing.role;
      const nextActive = isActive === undefined ? existing.isActive : (isActive ? 1 : 0);
      if (existing.id === req.user.id && (!nextActive || nextRole !== 'OWNER')) {
        return res.status(400).json({ error: 'Cannot disable or demote your own Owner account' });
      }
      const nextHash = password ? hashPassword(password) : existing.passwordHash;
      await db.run(
        'UPDATE users SET name = ?, phone = ?, role = ?, isActive = ?, passwordHash = ? WHERE id = ?',
        [name ? String(name).trim() : existing.name, phone ?? existing.phone, nextRole, nextActive, nextHash, req.params.id]
      );
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/users/:id', requireRole('OWNER'), async (req, res) => {
    if (req.params.id === req.user.id) return res.status(400).json({ error: 'Cannot delete your own account' });
    try {
      const db = await getDb();
      await db.run('DELETE FROM users WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ---- B2B Dealer Portal (Live Godown Stock + Wholesale Pricing + Bulk Orders) ----
  app.get('/api/b2b/catalog', requireRole('B2B_DEALER', 'OWNER'), async (req, res) => {
    try {
      const db = await getDb();
      const rows = await db.all(`
        SELECT p.id, p.name, p.sku, p.category, p.tileType, p.pricingMode, p.brandName, p.originCountry,
               p.tileWidth, p.tileHeight, p.tilesPerBox, p.boxPrice, p.wholesalePrice, p.leadTimeDays, p.imageUrl,
               COALESCE(SUM(b.boxesAvailable - b.reservedBoxes), 0) AS availableBoxes
        FROM products p
        LEFT JOIN product_batches b ON b.productId = p.id
        GROUP BY p.id
        ORDER BY p.name ASC
      `);
      res.json(rows.map((r) => ({
        ...r,
        dealerRate: r.wholesalePrice > 0 ? r.wholesalePrice : r.boxPrice,
      })));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/b2b/orders', requireRole('B2B_DEALER', 'OWNER'), async (req, res) => {
    const { items, note } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Add at least one tile to your order' });
    try {
      const db = await getDb();
      const total = Math.round(items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0));
      const id = randomUUID();
      await db.run(
        `INSERT INTO b2b_orders (id, dealerId, dealerName, dealerPhone, itemsJson, total, note, status, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
        [id, req.user.id, req.user.name, req.user.phone || '', JSON.stringify(items), total, note || null, new Date().toISOString()]
      );
      res.status(201).json({ id });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/b2b/orders', requireRole('B2B_DEALER', 'OWNER', 'CASHIER'), async (req, res) => {
    try {
      const db = await getDb();
      const rows = req.user.role === 'B2B_DEALER'
        ? await db.all('SELECT * FROM b2b_orders WHERE dealerId = ? ORDER BY createdAt DESC LIMIT 100', [req.user.id])
        : await db.all('SELECT * FROM b2b_orders ORDER BY createdAt DESC LIMIT 200');
      res.json(rows.map((r) => ({ ...r, items: JSON.parse(r.itemsJson), itemsJson: undefined })));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/b2b/orders/:id', requireRole('OWNER', 'CASHIER'), async (req, res) => {
    const { status } = req.body || {};
    if (!B2B_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
    try {
      const db = await getDb();
      await db.run('UPDATE b2b_orders SET status = ? WHERE id = ?', [status, req.params.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
