export type MeasurementUnit = 'mm' | 'cm' | 'inches' | 'feet';

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  image: string; // Base64 or URL
  bgColor?: string;
}

export type TileType = 'BOXED' | 'CUSTOMIZED' | 'IMPORTED';
export type PricingMode = 'PER_BOX' | 'PER_SQFT' | 'PER_SQM' | 'PER_RUNNING_FT' | 'PER_PIECE';

export interface Product {
  id: string;
  name: string;
  tileWidth: number; // ALWAYS stored in mm internally
  tileHeight: number; // ALWAYS stored in mm internally
  tilesPerBox: number;
  boxPrice: number; // price per pricing unit (box for PER_BOX)
  imageUrl?: string; // Base64 encoded image
  category?: string;
  // Phase 1 inventory fields (all optional for backwards compatibility)
  sku?: string;
  tileType?: TileType;
  pricingMode?: PricingMode;
  brandName?: string;
  originCountry?: string;
  leadTimeDays?: number;
  minOrderArea?: number;
  purchaseCost?: number;
  wholesalePrice?: number;
  lowStockThreshold?: number;
  // Public storefront only
  stockStatus?: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'MADE_TO_ORDER' | 'ON_REQUEST';
}

export interface ShopSettings {
  shopName: string;
  whatsappNumber: string;
  address: string;
  defaultWastage: string;
  publicUrl: string;
  storeSlug?: string;
  planTier?: PlanTier;
}

export interface QuoteRecord {
  id: string;
  customerName: string;
  customerPhone: string;
  items: { name: string; qty: string; price: number }[];
  total: number;
  status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'LOST';
  createdAt: string;
}

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'MADE_TO_ORDER';

export interface InventoryRow {
  id: string;
  name: string;
  sku?: string;
  category?: string;
  tileType: TileType;
  pricingMode: PricingMode;
  originCountry?: string;
  tilesPerBox: number;
  boxPrice: number;
  purchaseCost: number;
  lowStockThreshold: number;
  totalBoxes: number;
  looseTiles: number;
  damagedTiles: number;
  reservedBoxes: number;
  availableBoxes: number;
  stockValue: number;
  batchCount: number;
  status: StockStatus;
}

export interface Warehouse { id: string; name: string; location?: string }

export interface ProductBatch {
  id: string;
  productId: string;
  warehouseId: string;
  warehouseName?: string;
  batchCode?: string;
  shadeNo?: string;
  caliber?: string;
  containerNo?: string;
  supplierName?: string;
  landedCostPerUnit: number;
  boxesAvailable: number;
  looseTiles: number;
  damagedTiles: number;
  reservedBoxes: number;
  createdAt: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName?: string;
  batchCode?: string;
  shadeNo?: string;
  warehouseName?: string;
  type: string;
  boxesDelta: number;
  tilesDelta: number;
  note?: string;
  createdAt: string;
}

export interface Deduction {
  id: string;
  name: string;
  width: number; // in mm
  height: number; // in mm
}

export interface CartItem {
  id: string;
  product: Product;
  roomWidth: number; // in mm
  roomDepth: number; // in mm
  roomHeight: number; // in mm (0 if floor only)
  isFloorOnly: boolean;
  deductions: Deduction[];
  calculated: {
    totalArea: number; // sq mm
    tilesNeeded: number;
    boxesNeeded: number;
    totalPrice: number;
    wastagePercent?: number;
    quantity?: number;
    unitLabel?: string;
  };
}

export type PaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER';

export interface InvoiceItem {
  id: string;
  productId: string;
  productName: string;
  batchLabel?: string;
  pricingMode: PricingMode;
  boxes: number;
  looseTiles: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  costTotal: number;
}

export interface InvoicePayment {
  id: string;
  method: PaymentMethod;
  amount: number;
  createdAt: string;
}

export interface JobOrder {
  id: string;
  invoiceId: string;
  invoiceNo?: number;
  customerName?: string;
  customerPhone?: string;
  productName: string;
  specs?: string;
  quantity: number;
  status: 'PLACED' | 'IN_PRODUCTION' | 'QUALITY_CHECK' | 'READY' | 'DELIVERED' | 'CANCELLED';
  expectedReadyDate?: string;
  balanceDue?: number;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNo: number;
  customerName?: string;
  customerPhone?: string;
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: string;
  status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'VOID';
  note?: string;
  createdAt: string;
  itemCount?: number;
  items?: InvoiceItem[];
  payments?: InvoicePayment[];
  jobOrders?: JobOrder[];
}

export interface SalesSummary {
  invoiceCount: number;
  revenue: number;
  discounts: number;
  grossProfit: number;
  collected: { method: string; amount: number }[];
  collectedTotal: number;
  outstanding: number;
  outstandingCount: number;
  topProducts: { name: string; revenue: number; quantity: number }[];
}

export type PartyType = 'CUSTOMER' | 'SUPPLIER';

export interface Party {
  id: string;
  type: PartyType;
  name: string;
  phone?: string;
  company?: string;
  address?: string;
  openingBalance: number;
  note?: string;
  totalCharged: number;
  totalPaid: number;
  currentBalance: number;
  entryCount: number;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  partyId: string;
  entryType: 'CHARGE' | 'PAYMENT';
  amount: number;
  method?: string;
  referenceId?: string;
  note?: string;
  entryDate: string;
  createdAt: string;
  runningBalance: number;
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  note?: string;
  expenseDate: string;
  createdAt: string;
}

export interface PnLReport {
  invoiceCount: number;
  revenue: number;
  discounts: number;
  cogs: number;
  grossProfit: number;
  breakageLoss: number;
  operatingExpenses: number;
  expensesByCategory: { category: string; amount: number; count: number }[];
  netProfit: number;
  receivablesTotal: number;
  payablesTotal: number;
}

export type UserRole = 'SUPER_ADMIN' | 'OWNER' | 'CASHIER' | 'GODOWN_MANAGER' | 'B2B_DEALER';
export type PlanTier = 'STARTER' | 'PRO' | 'ENTERPRISE';

export interface AuthUser {
  id: string;
  storeId: string;
  name: string;
  username: string;
  phone?: string;
  role: UserRole;
  storeName?: string;
  storeSlug?: string;
  planTier?: PlanTier;
  storeExpiresAt?: string | null;
}

export interface StoreSummary {
  id: string;
  name: string;
  slug: string;
  planTier: PlanTier;
  isActive: number;
  expiresAt?: string | null;
  ownerName?: string;
  ownerPhone?: string;
  userCount: number;
  productCount: number;
  invoiceCount: number;
  totalRevenue: number;
  createdAt: string;
}

export interface StaffUser extends AuthUser {
  isActive: number;
  createdAt: string;
}

export interface B2BProduct {
  id: string;
  name: string;
  sku?: string;
  category?: string;
  tileType: TileType;
  pricingMode: PricingMode;
  brandName?: string;
  originCountry?: string;
  tileWidth: number;
  tileHeight: number;
  tilesPerBox: number;
  boxPrice: number;
  wholesalePrice: number;
  dealerRate: number;
  leadTimeDays?: number;
  imageUrl?: string;
  availableBoxes: number;
}

export interface B2BOrder {
  id: string;
  dealerId: string;
  dealerName: string;
  dealerPhone?: string;
  items: { productId: string; name: string; qty: number; rate: number; unit: string }[];
  total: number;
  note?: string;
  status: 'PENDING' | 'APPROVED' | 'DISPATCHED' | 'REJECTED';
  createdAt: string;
}
