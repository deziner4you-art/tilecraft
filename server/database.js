import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbPromise = null;

// Phase 1: new product columns (added via safe, idempotent migration)
const PRODUCT_NEW_COLUMNS = [
  ['sku', 'TEXT'],
  ['tileType', "TEXT NOT NULL DEFAULT 'BOXED'"], // BOXED | CUSTOMIZED | IMPORTED
  ['pricingMode', "TEXT NOT NULL DEFAULT 'PER_BOX'"], // PER_BOX | PER_SQFT | PER_SQM | PER_RUNNING_FT | PER_PIECE
  ['brandName', 'TEXT'],
  ['originCountry', 'TEXT'],
  ['leadTimeDays', 'INTEGER DEFAULT 0'],
  ['minOrderArea', 'REAL DEFAULT 0'],
  ['purchaseCost', 'REAL DEFAULT 0'],
  ['wholesalePrice', 'REAL DEFAULT 0'],
  ['lowStockThreshold', 'INTEGER DEFAULT 10'],
];

export async function getDb() {
  if (!dbPromise) {
    dbPromise = open({
      filename: process.env.DB_PATH || path.join(__dirname, 'pos.db'),
      driver: sqlite3.Database
    }).then(async (db) => {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          tileWidth REAL NOT NULL,
          tileHeight REAL NOT NULL,
          tilesPerBox INTEGER NOT NULL,
          boxPrice REAL NOT NULL,
          imageUrl TEXT,
          category TEXT
        );

        CREATE TABLE IF NOT EXISTS banners (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          subtitle TEXT NOT NULL,
          image TEXT NOT NULL,
          bgColor TEXT
        );

        CREATE TABLE IF NOT EXISTS warehouses (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          location TEXT
        );

        CREATE TABLE IF NOT EXISTS product_batches (
          id TEXT PRIMARY KEY,
          productId TEXT NOT NULL,
          warehouseId TEXT,
          batchCode TEXT,
          shadeNo TEXT,
          caliber TEXT,
          containerNo TEXT,
          supplierName TEXT,
          landedCostPerUnit REAL DEFAULT 0,
          boxesAvailable REAL NOT NULL DEFAULT 0,
          looseTiles INTEGER NOT NULL DEFAULT 0,
          damagedTiles INTEGER NOT NULL DEFAULT 0,
          reservedBoxes REAL NOT NULL DEFAULT 0,
          createdAt TEXT NOT NULL,
          FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS stock_movements (
          id TEXT PRIMARY KEY,
          productId TEXT NOT NULL,
          batchId TEXT,
          warehouseId TEXT,
          type TEXT NOT NULL,
          boxesDelta REAL NOT NULL DEFAULT 0,
          tilesDelta INTEGER NOT NULL DEFAULT 0,
          referenceId TEXT,
          note TEXT,
          createdAt TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_batches_product ON product_batches(productId);
        CREATE INDEX IF NOT EXISTS idx_movements_product ON stock_movements(productId);

        CREATE TABLE IF NOT EXISTS invoices (
          id TEXT PRIMARY KEY,
          invoiceNo INTEGER NOT NULL UNIQUE,
          customerName TEXT,
          customerPhone TEXT,
          subtotal REAL NOT NULL DEFAULT 0,
          discount REAL NOT NULL DEFAULT 0,
          total REAL NOT NULL DEFAULT 0,
          paidAmount REAL NOT NULL DEFAULT 0,
          balanceDue REAL NOT NULL DEFAULT 0,
          paymentMethod TEXT,
          status TEXT NOT NULL DEFAULT 'PAID',
          note TEXT,
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS invoice_items (
          id TEXT PRIMARY KEY,
          invoiceId TEXT NOT NULL,
          productId TEXT,
          productName TEXT NOT NULL,
          batchId TEXT,
          batchLabel TEXT,
          pricingMode TEXT NOT NULL DEFAULT 'PER_BOX',
          boxes REAL NOT NULL DEFAULT 0,
          looseTiles INTEGER NOT NULL DEFAULT 0,
          quantity REAL NOT NULL DEFAULT 0,
          unitPrice REAL NOT NULL DEFAULT 0,
          lineTotal REAL NOT NULL DEFAULT 0,
          costTotal REAL NOT NULL DEFAULT 0,
          FOREIGN KEY (invoiceId) REFERENCES invoices(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS invoice_payments (
          id TEXT PRIMARY KEY,
          invoiceId TEXT NOT NULL,
          method TEXT NOT NULL,
          amount REAL NOT NULL,
          createdAt TEXT NOT NULL,
          FOREIGN KEY (invoiceId) REFERENCES invoices(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS custom_job_orders (
          id TEXT PRIMARY KEY,
          invoiceId TEXT NOT NULL,
          invoiceItemId TEXT,
          productId TEXT,
          productName TEXT NOT NULL,
          specs TEXT,
          quantity REAL NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'PLACED',
          expectedReadyDate TEXT,
          createdAt TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_invoices_created ON invoices(createdAt);
        CREATE INDEX IF NOT EXISTS idx_items_invoice ON invoice_items(invoiceId);
        CREATE INDEX IF NOT EXISTS idx_payments_invoice ON invoice_payments(invoiceId);

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT
        );

        CREATE TABLE IF NOT EXISTS quotes (
          id TEXT PRIMARY KEY,
          customerName TEXT NOT NULL,
          customerPhone TEXT NOT NULL,
          itemsJson TEXT NOT NULL,
          total REAL NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'NEW',
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS parties (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          name TEXT NOT NULL,
          phone TEXT,
          company TEXT,
          address TEXT,
          openingBalance REAL NOT NULL DEFAULT 0,
          note TEXT,
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ledger_entries (
          id TEXT PRIMARY KEY,
          partyId TEXT NOT NULL,
          entryType TEXT NOT NULL,
          amount REAL NOT NULL,
          method TEXT,
          referenceId TEXT,
          note TEXT,
          entryDate TEXT NOT NULL,
          createdAt TEXT NOT NULL,
          FOREIGN KEY (partyId) REFERENCES parties(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS expenses (
          id TEXT PRIMARY KEY,
          category TEXT NOT NULL,
          amount REAL NOT NULL,
          paymentMethod TEXT NOT NULL DEFAULT 'CASH',
          note TEXT,
          expenseDate TEXT NOT NULL,
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS stores (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT UNIQUE,
          planTier TEXT NOT NULL DEFAULT 'PRO',
          isActive INTEGER NOT NULL DEFAULT 1,
          expiresAt TEXT,
          ownerName TEXT,
          ownerPhone TEXT,
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS store_settings (
          storeId TEXT NOT NULL,
          key TEXT NOT NULL,
          value TEXT,
          PRIMARY KEY (storeId, key)
        );

        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          storeId TEXT NOT NULL DEFAULT 'default-store',
          name TEXT NOT NULL,
          username TEXT NOT NULL UNIQUE,
          phone TEXT,
          passwordHash TEXT NOT NULL,
          role TEXT NOT NULL,
          isActive INTEGER NOT NULL DEFAULT 1,
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS b2b_orders (
          id TEXT PRIMARY KEY,
          dealerId TEXT NOT NULL,
          dealerName TEXT NOT NULL,
          dealerPhone TEXT,
          itemsJson TEXT NOT NULL,
          total REAL NOT NULL DEFAULT 0,
          note TEXT,
          status TEXT NOT NULL DEFAULT 'PENDING',
          createdAt TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_parties_type ON parties(type);
        CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger_entries(partyId);
        CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expenseDate);
        CREATE INDEX IF NOT EXISTS idx_b2b_dealer ON b2b_orders(dealerId);
      `);

      // Idempotent column migration for existing pos.db files
      const cols = await db.all('PRAGMA table_info(products)');
      const existing = new Set(cols.map((c) => c.name));
      for (const [name, def] of PRODUCT_NEW_COLUMNS) {
        if (!existing.has(name)) {
          await db.exec(`ALTER TABLE products ADD COLUMN ${name} ${def}`);
        }
      }

      // Phase 4 migration: link invoices to registered customer partyId
      const invCols = await db.all('PRAGMA table_info(invoices)');
      if (!invCols.some((c) => c.name === 'partyId')) {
        await db.exec('ALTER TABLE invoices ADD COLUMN partyId TEXT');
      }

      // SaaS Step 1 migration: extend stores + add storeId to every tenant table
      const storeCols = new Set((await db.all('PRAGMA table_info(stores)')).map((c) => c.name));
      for (const [col, def] of [
        ['isActive', 'INTEGER NOT NULL DEFAULT 1'],
        ['expiresAt', 'TEXT'],
        ['ownerName', 'TEXT'],
        ['ownerPhone', 'TEXT'],
      ]) {
        if (!storeCols.has(col)) await db.exec(`ALTER TABLE stores ADD COLUMN ${col} ${def}`);
      }

      const TENANT_TABLES = [
        'products', 'banners', 'warehouses', 'product_batches', 'stock_movements',
        'quotes', 'invoices', 'invoice_items', 'invoice_payments', 'custom_job_orders',
        'parties', 'ledger_entries', 'expenses', 'b2b_orders',
      ];
      for (const tbl of TENANT_TABLES) {
        const tCols = new Set((await db.all(`PRAGMA table_info(${tbl})`)).map((c) => c.name));
        if (!tCols.has('storeId')) {
          await db.exec(`ALTER TABLE ${tbl} ADD COLUMN storeId TEXT NOT NULL DEFAULT 'default-store'`);
        }
        await db.exec(`CREATE INDEX IF NOT EXISTS idx_${tbl}_store ON ${tbl}(storeId)`);
      }

      // Migrate legacy global settings into store_settings for default-store once
      const ssCount = await db.get('SELECT COUNT(*) AS c FROM store_settings');
      if (ssCount.c === 0) {
        const oldSettings = await db.all("SELECT key, value FROM settings WHERE key != '_auth_secret'");
        for (const r of oldSettings) {
          await db.run(
            'INSERT OR IGNORE INTO store_settings (storeId, key, value) VALUES (?, ?, ?)',
            ['default-store', r.key, r.value]
          );
        }
      }

      // Default warehouse for default-store
      const wh = await db.get("SELECT COUNT(*) AS c FROM warehouses WHERE storeId = 'default-store'");
      if (wh.c === 0) {
        await db.run(
          'INSERT INTO warehouses (id, storeId, name, location) VALUES (?, ?, ?, ?)',
          ['main-showroom', 'default-store', 'Main Showroom', '']
        );
      }
      await db.exec('PRAGMA foreign_keys = ON');
      return db;
    });
  }
  return dbPromise;
}
