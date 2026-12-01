# TileCraft Pro â€” Commercial SaaS, Wholesaler ERP & Customer Calculator Master Plan

## 1. Current State (Prototype Foundation)
We have a working full-stack prototype tailored for the tile industry:
- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + Motion (`vite` on port `4000`).
- **Backend:** Node.js + Express + SQLite (`server/server.js`, `server/database.js`, `server/pos.db` on port `5000`).
- **Completed Modules:**
  - **Product Catalog (`Shop`):** Full-width Hero Banner Slider, category filtering (`Bathroom`, `Bedroom`, `Kitchen`, `Floor`), unit switcher (`mm`, `cm`, `inches`, `feet`), and PKR box pricing.
  - **Tile Calculator Engine (`Calc`):** Floor & Wall area calculation with Door/Window/Exhaust deductions and millimeter-normalized unit conversions.
  - **Admin Panel (v1):** Password-gated (`1234`) product & banner CRUD and walk-in Counter Calculator.
  - **Partial Persistence:** Products and Banners are persisted in SQLite; Cart and unit preferences currently remain in `localStorage`.

---

## 2. Commercialization Strategy (Go-To-Market & SaaS Model)

### Product Positioning
Transform TileCraft Pro from a single-shop quotation tool into a **Multi-Tenant Commercial Platform** for tile showrooms, dealers, wholesalers, and importers â€” solving the industry's core pain points: manual calculation errors, shade/batch mismatches, untracked godown stock, and slow customer quoting.

### Multi-Tenant SaaS Tiers
Each tile seller receives an isolated storefront (`shopname.tilecraft.pk` or custom domain) plus a private ERP/POS backend:

| Tier | Target Audience | Core Capabilities | Suggested Pricing (PKR) |
| :--- | :--- | :--- | :--- |
| **Starter (Digital Showroom)** | Small/Medium Retail Showrooms | Branded catalog, **QR Codes for display boards**, Customer Room Calculator, 1-click WhatsApp Quote & PDF Estimate | PKR 3,000 â€“ 5,000 / mo |
| **Pro (Showroom + POS/Inventory)** | Active Dealers & Tile Marts | Full stock tracking (**Boxed, Customized, Imported**), Batch/Shade tracking, Breakage log, POS Invoicing, Customer & Supplier Udhaar (Ledgers) | PKR 8,000 â€“ 15,000 / mo |
| **Enterprise (Wholesaler & B2B)** | Wholesalers, Importers & Multi-Branch Chains | Multi-godown (warehouse) transfers, Import Landed-Cost calculator, Staff Roles & Permissions, **B2B Sub-Dealer Portal** (wholesale rates + live stock), Custom Domain | PKR 20,000+ / mo (or Setup + AMC) |

### Key Growth Hook: Showroom QR Display Workflow
1. Seller prints a unique **QR Code** from the Admin panel and sticks it on each physical tile display board in the showroom.
2. Walk-in customers scan the QR code on their phone â†’ opens that exact tile's page â†’ enters room dimensions â†’ sees instant boxes/sq.ft and total cost â†’ clicks **"Send Quote on WhatsApp"** directly to the salesman.

---

## 3. Dual-End Platform Architecture

```text
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚                     MULTI-TENANT CLOUD BACKEND                       â”‚
â”‚   Stores â€¢ Auth/Roles â€¢ 3-Type Inventory â€¢ Batches â€¢ POS â€¢ Ledgers   â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
                  â”‚                                â”‚
                  â–¼                                â–¼
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”  â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚     END 1: DIRECT CUSTOMER PORTAL  â”‚  â”‚   END 2: WHOLESALER / SELLER ERP   â”‚
â”‚      (Public Storefront & QR)      â”‚  â”‚     (Protected Admin & POS App)    â”‚
â”œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¤  â”œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¤
â”‚ â€¢ Branded Storefront & Banners     â”‚  â”‚ â€¢ 3-Type Stock: Boxed, Customized, â”‚
â”‚ â€¢ Filter by Category, Size,        â”‚  â”‚   Imported Tiles                   â”‚
â”‚   Finish & Origin (Local/Imported/ â”‚  â”‚ â€¢ Batch / Shade / Caliber Control  â”‚
â”‚   Customized)                      â”‚  â”‚ â€¢ Multi-Godown & Breakage Logs     â”‚
â”‚ â€¢ Smart Room Calculator:           â”‚  â”‚ â€¢ Import Landed Cost & P&L Engine  â”‚
â”‚   - Floor & Wall Modes             â”‚  â”‚ â€¢ Counter POS + Printable Invoices â”‚
â”‚   - Door/Window/Exhaust Deductions â”‚  â”‚ â€¢ Automatic Stock Deduction        â”‚
â”‚   - Wastage % Slider (5%â€“15%)      â”‚  â”‚ â€¢ Custom Job Orders Tracking       â”‚
â”‚   - Auto Boxed vs. Custom Pricing  â”‚  â”‚ â€¢ Customer & Supplier Ledgers      â”‚
â”‚ â€¢ Safe Stock Status Only:          â”‚  â”‚   (Udhaar / Advance / Partial Pay) â”‚
â”‚   "In Stock" / "Low Stock" /       â”‚  â”‚ â€¢ Staff Roles (Owner, Cashier,     â”‚
â”‚   "Made to Order (X days)"         â”‚  â”‚   Godown Keeper)                   â”‚
â”‚   (Cost & exact qty stay hidden)   â”‚  â”‚ â€¢ B2B Dealer Portal (Wholesale     â”‚
â”‚ â€¢ 1-Click WhatsApp Quote, PDF      â”‚  â”‚   Pricing & Bulk Order Requests)   â”‚
â”‚   Estimate & Sample/Booking Req.   â”‚  â”‚ â€¢ Printable QR Codes per Product   â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

---

## 4. Unified Wholesaler Backend: Supporting All 3 Tile Categories

Every product in the catalog supports a `tileType` (`BOXED`, `CUSTOMIZED`, `IMPORTED`) and a `pricingMode` (`PER_BOX`, `PER_SQFT`, `PER_SQM`, `PER_RUNNING_FT`, `PER_PIECE`) so wholesalers manage all inventory in one system.

### A. Boxed Pack Fixed-Size Tiles (Local / Standard)
- **Inventory Tracking:** `boxesInStock`, `looseTiles`, `tilesPerBox`, `coverageSqFtPerBox`, `tileWidth` & `tileHeight` (stored in `mm`).
- **Batch, Shade & Caliber Tracking:** Multiple stock batches per product (`batchCode`, `shadeNo`, `caliber`, `godownLocation`, `boxesAvailable`). Prevents mixing mismatched color shades on a single customer order.
- **Calculation Mode:** Room Net Area (+ Wastage %) â†’ Tiles Needed â†’ `Math.ceil` Boxes Needed Ã— Box Price.

### B. Customized Tiles (Cut-to-Size / CNC / Borders / Motifs / Made-to-Order)
- **Flexible Sizing & Pricing:** Sold by `PER_SQFT`, `PER_SQM`, `PER_RUNNING_FT`, or `PER_PIECE` (fixed box packing optional).
- **Production & Order Fields:** `minOrderArea`, `leadTimeDays` (e.g., 5â€“7 days), `allowCustomDimensions`, `baseSlabProductId` (optional link to raw slab stock).
- **Custom Job Order Lifecycle:** Instead of instant box deduction, checkout creates a trackable job order: `Order Placed â†’ Advance Paid â†’ Cutting/Printing â†’ Quality Check â†’ Ready â†’ Delivered`.

### C. Imported Tiles (Spain, Italy, Iran, China, Turkey, etc.)
- **Shipment & Origin Metadata:** `originCountry`, `brandName`, `supplierId`, `containerNo` / `lotNo`, `arrivalDate`.
- **Landed Cost Calculator:**
  - `Purchase Price (Foreign Currency)` Ã— `Exchange Rate` + `Sea/Land Freight` + `Customs Duty & Taxes` + `Port Clearing & Transport` = **True Landed Cost per Box / Sq.M**.
  - Enables accurate real-time Profit & Loss tracking per container/lot.
- **Breakage & Damage Stock:** Dedicated `damagedBoxes` / `damagedTiles` counter for transit or warehouse breakage (separating write-offs and discounted clearance sales from Grade-A stock).

### D. Unified Stock Movement Ledger (Audit Trail)
Every inventory change writes an immutable record to `stock_movements`:
- `STOCK_IN` (Factory Purchase / Container Unloading)
- `SALE` (POS Checkout auto-deduction)
- `RESERVE` / `RELEASE` (Customer advance hold on a specific batch)
- `BREAKAGE` (Damaged in transit or godown)
- `RETURN` (Customer return back to batch)
- `GODOWN_TRANSFER` (Movement between warehouses/showroom)

---

## 5. Core Database Schema Blueprint (Target State)

To scale from single-shop SQLite to multi-tenant PostgreSQL, every table includes `store_id`:

- **`stores`:** `id`, `name`, `slug`, `logo_url`, `whatsapp_number`, `address`, `currency`, `plan_tier`, `is_active`
- **`users`:** `id`, `store_id`, `name`, `email`, `phone`, `password_hash`, `role` (`SUPER_ADMIN`, `OWNER`, `CASHIER`, `GODOWN_MANAGER`, `B2B_DEALER`)
- **`warehouses`:** `id`, `store_id`, `name`, `location` (e.g., Main Showroom, Ring Road Godown)
- **`products`:** `id`, `store_id`, `sku`, `name`, `category`, `finish`, `tile_type` (`BOXED` | `CUSTOMIZED` | `IMPORTED`), `pricing_mode`, `tile_width_mm`, `tile_height_mm`, `tiles_per_box`, `retail_price`, `wholesale_price`, `purchase_cost`, `lead_time_days`, `origin_country`, `image_url`, `is_public`
- **`product_batches`:** `id`, `store_id`, `product_id`, `warehouse_id`, `batch_code`, `shade_no`, `caliber`, `container_no`, `landed_cost`, `boxes_available`, `loose_tiles_available`, `damaged_tiles`, `reserved_boxes`
- **`stock_movements`:** `id`, `store_id`, `product_id`, `batch_id`, `warehouse_id`, `type`, `boxes_delta`, `tiles_delta`, `reference_id`, `note`, `created_by`, `created_at`
- **`custom_job_orders`:** `id`, `store_id`, `invoice_id`, `product_id`, `custom_specs_json`, `area_sqft`, `status`, `expected_ready_date`, `advance_paid`
- **`quotes`:** `id`, `store_id`, `customer_name`, `customer_phone`, `items_json`, `total_estimate`, `status` (`NEW`, `CONTACTED`, `CONVERTED_TO_SALE`), `created_at`
- **`invoices` & `invoice_items`:** Sales header, payment method (`CASH`, `CARD`, `BANK_TRANSFER`, `CREDIT_UDHAAR`), discount, tax, paid amount, balance due, linked batch deductions
- **`customers` & `suppliers` + `ledger_entries`:** Running balances, Udhaar/credit tracking, advance payments, payment receipts
- **`expenses`:** Daily shop/godown operating expenses (labor, loading, electricity, rent) for net P&L reporting

---

## 6. Technical Upgrades Required for Commercial Production

1. **Database Upgrade:** Keep SQLite for local offline development/single-shop installs; migrate to **PostgreSQL** with `store_id` tenant scoping for cloud SaaS deployment.
2. **Cloud Media Storage:** Replace Base64 image strings in the database (`50mb` JSON payload) with object storage (**Cloudflare R2**, **AWS S3**, or **Cloudinary**) storing optimized WebP URLs.
3. **Authentication & Security:**
   - Replace hardcoded `MASTER_PASSWORD = '1234'` with bcrypt password hashing + JWT / HTTP-only session cookies.
   - Strictly separate **Public Customer APIs** (hiding `purchase_cost`, `landed_cost`, `wholesale_price`, and exact godown totals) from **Authenticated Seller/ERP APIs**.
4. **Calculator & Quoting Enhancements:**
   - Add **Wastage % selector** (default 5â€“10%) to both Customer Calculator and Counter Calculator.
   - Support dynamic calculation formulas for `BOXED`/`IMPORTED` vs. `CUSTOMIZED` tiles.
   - Add **PDF Quote/Invoice Generator** and **1-Click WhatsApp Share** (pre-filled room calculation summary).
5. **Deployment & Offline Resilience:**
   - Host API + Frontend + PostgreSQL on cloud infrastructure (e.g., Railway / VPS / Render) with automated daily DB backups.
   - Add PWA support so showroom POS continues operating cleanly even on unstable internet connections.

---

## 7. Phased Implementation Roadmap

### Phase 1: 3-Tile-Type Inventory & Batch Stock Foundation â€” âœ… IMPLEMENTED (v1)
- âœ… `products` extended: `tileType`, `pricingMode`, `sku`, `brandName`, `originCountry`, `leadTimeDays`, `purchaseCost`, `wholesalePrice`, `lowStockThreshold` (auto-migrating, existing data preserved).
- âœ… New tables `warehouses`, `product_batches`, `stock_movements` + APIs: `/api/inventory`, `/api/inventory/low-stock`, `/api/products/:id/batches`, `/api/stock/{in,breakage,adjust,reserve,transfer,movements}`, `/api/warehouses`.
- âœ… Landed-cost engine on Stock In (foreign price Ã— exchange rate + freight + customs + clearing + other).
- âœ… Admin UI: product form with Boxed/Customized/Imported fields; new **Inventory** tab (stock summary, low-stock status, Stock In, batches, breakage, return/adjust, reserve/release, godown transfer, movement log).
- âš ï¸ Known gaps (planned): `/api/products` still exposes `purchaseCost` publicly (fixed with public/private API split in Phase 2/5); admin password still `1234` until Phase 5.
- Upgrade `products` schema to support `tileType` (`BOXED`, `CUSTOMIZED`, `IMPORTED`), `pricingMode`, `originCountry`, `leadTimeDays`, `purchaseCost`, `wholesalePrice`, and `retailPrice`.
- Add `product_batches` (Batch/Shade/Container/Godown/Damaged stock) and `stock_movements` tables + REST APIs.
- Build Admin UI for **Stock In (Purchase / Container Import with Landed Cost)**, **Breakage Logging**, and **Low-Stock Alerts**.

### Phase 2: Enhanced Direct Customer Portal & Smart Calculator — ✅ IMPLEMENTED (v1)
- ✅ Public API split: `/api/public/products` hides cost/wholesale/exact stock and adds a safe stock badge (In Stock / Low Stock / Out of Stock / Made to Order / On Request). Storefront uses it; admin loads costs separately.
- ✅ Shared estimate engine (`src/utils/estimate.ts`): wastage % slider + tile-type aware pricing (box / sq.ft / sq.m / running ft / piece), min-order warning; used by customer and counter calculators.
- ✅ Customer quotes: name+phone **Request Quote** (saved to `quotes`) and **WhatsApp** estimate link; admin **Quotes & Shop** tab with status tracking + shop settings (name, WhatsApp, default wastage, public URL).
- ✅ QR labels: per-tile and bulk printable QR codes opening `/?product=<id>` directly in the calculator.
- ⚠️ Still open: PDF quote download (print-to-PDF only for QR labels), real auth for admin/quotes endpoints (Phase 5).

#### Original Phase 2 scope
- Add **Wastage % slider**, tile-type-aware calculation (Boxes vs. Sq.Ft/Piece), and safe public availability badges (`In Stock`, `Low Stock`, `Made to Order`).
- Add **1-Click WhatsApp Estimate**, **Printable PDF Quote**, and **Customer Inquiry/Quote Submission** (visible in Seller Admin dashboard).
- Generate **Printable QR Codes** per tile in Admin for physical showroom displays.

### Phase 3: POS Checkout, Invoicing & Custom Job Orders — ✅ IMPLEMENTED (v1)
- ✅ Transactional POS backend (`server/pos.js`): `invoices`, `invoice_items`, `invoice_payments`, and `custom_job_orders` tables with serialized SQLite transactions.
- ✅ Automatic batch stock deduction (boxes + loose tiles or non-box units), automatic `SALE` movement logging, split/partial payments (`Cash`, `Card`, `Bank Transfer`, `Credit/Udhaar`), later payment collection, and invoice voiding (restores stock + cancels active job orders).
- ✅ Admin **POS Checkout** tab (`src/screens/POSTerminal.tsx`): product search, batch/shade selector, made-to-order custom tile specs, editable line rates, split payments, and printable/Save-as-PDF invoices (`src/utils/invoicePrint.ts`).
- ✅ Admin **Sales & Orders** tab (`src/screens/SalesManager.tsx`): revenue/gross-profit/collections/outstanding dashboard (`Today`, `7 Days`, `This Month`, `All Time`), top sellers, searchable invoice history, Udhaar payment collection, void workflow, and active **Custom Job Orders** status tracker (`Order Placed → In Production → Quality Check → Ready → Delivered`).

### Phase 4: Financial Ledgers, Expenses & Profit/Loss (ERP) — ✅ IMPLEMENTED (v1)
- ✅ **Database & API (`server/finance.js`):** Added `parties` (`CUSTOMER` / `SUPPLIER`), `ledger_entries` (chronological running balance), and `expenses` tables, plus `/api/parties`, `/api/parties/:id/ledger`, `/api/expenses`, and `/api/finance/pnl`.
- ✅ **Live POS ↔ Customer Ledger Sync:** POS Checkout (`src/screens/POSTerminal.tsx`) can link an invoice to a registered Customer account (`partyId`), automatically recording bill charges, upfront payments, later collected payments, and void reversals in their ledger.
- ✅ **Admin Accounts & P&L Tab (`src/screens/FinanceManager.tsx`):**
  - **P&L Dashboard:** Revenue, Landed COGS, Gross Profit, Breakage Loss, Operating Expenses (with category breakdown bars), Net Profit, and Receivables vs. Supplier Payables.
  - **Customer Udhaar & Supplier Payables:** Add contractors/factories with opening balances, view statements with running balances, and record charges/bills or payments.
  - **Daily Shop Expenses:** Quick logging by category (`Labor / Loading`, `Electricity & Utilities`, `Rent`, `Transport`, `Tea & Hospitality`, etc.) with date-range filtering.

### Phase 5: Multi-Tenant SaaS, Auth Roles & B2B Dealer Portal — ✅ IMPLEMENTED (v1)
- ✅ **Real Authentication & RBAC (`server/auth.js`):** Replaced `'1234'` with scrypt password hashing + HMAC-SHA256 signed session tokens, default seeded Owner (`admin` / `admin123`), and role-based route protection (`OWNER`, `CASHIER`, `GODOWN_MANAGER`, `B2B_DEALER`). Public customer storefront endpoints remain open without leaking costs or secrets.
- ✅ **Multi-Store Schema Foundation:** Added `stores` and `users` (`storeId`) tables for SaaS multi-tenancy readiness.
- ✅ **Team & B2B Orders Admin Tab (`src/screens/TeamB2BManager.tsx`):** Owner can create/disable/delete staff & B2B dealer accounts and approve/dispatch bulk dealer orders.
- ✅ **B2B Dealer Portal (`src/screens/B2BDealerPortal.tsx`):** Sub-dealers log in to view live godown stock, wholesale rates (with `purchaseCost` hidden), submit bulk orders, and track order statuses (`Pending → Approved → Dispatched`).
- ✅ **Full Multi-Tenant SaaS Isolation & Super Admin Panel (`server/auth.js`, `src/screens/SuperAdminPanel.tsx`):**
  - Added `storeId` isolation across all 14 tenant tables (`products`, `banners`, `warehouses`, `product_batches`, `stock_movements`, `quotes`, `invoices`, `invoice_items`, `invoice_payments`, `custom_job_orders`, `parties`, `ledger_entries`, `expenses`, `b2b_orders`) plus per-store `store_settings`.
  - Added `SUPER_ADMIN` role (`superadmin` / `super123`) with SaaS Control Panel to onboard tile shops, switch plans (`STARTER` / `PRO` / `ENTERPRISE`), suspend/activate stores, extend subscriptions (+30d / +1yr), and monitor platform GMV.
  - Added **Plan-Based Feature Gating** (backend + UI) and **Self-Service 14-Day Free Trial Shop Signup** (`/api/auth/register-shop`), plus isolated public storefronts (`/?store=<slug>`) and store-aware QR codes.
- ✅ **Step 3 Polish (Image Uploads & Customer PDF Quote):**
  - Added `/api/upload` (tenant-scoped disk storage under `/uploads/<storeId>/`) + `src/utils/media.ts` so product & banner photos no longer bloat SQLite with Base64 blobs.
  - Added **Print / Save PDF Quote** (`src/utils/quotePrint.ts`) on the customer calculator/cart alongside WhatsApp & Request Quote.
- 🔜 **Optional Future Scale (Step 4):** PostgreSQL migration & S3/R2 object storage when scaling beyond dozens of concurrent shops.

