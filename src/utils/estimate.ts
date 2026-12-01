import { Product, PricingMode } from '../tileModuleTypes';

const MM2_PER_SQFT = 92903.04;
const MM2_PER_SQM = 1_000_000;

export const PRICING_UNIT_LABEL: Record<PricingMode, { singular: string; plural: string; short: string }> = {
  PER_BOX: { singular: 'box', plural: 'boxes', short: 'box' },
  PER_SQFT: { singular: 'sq.ft', plural: 'sq.ft', short: 'sq.ft' },
  PER_SQM: { singular: 'sq.m', plural: 'sq.m', short: 'sq.m' },
  PER_RUNNING_FT: { singular: 'running ft', plural: 'running ft', short: 'rft' },
  PER_PIECE: { singular: 'piece', plural: 'pieces', short: 'pc' },
};

export interface Estimate {
  totalArea: number; // net area in mm² (before wastage)
  wastagePercent: number;
  tilesNeeded: number; // including wastage
  boxesNeeded: number; // including wastage (informational for non-box pricing)
  quantity: number; // billable quantity in the product's pricing unit
  unitLabel: string; // e.g. "boxes", "sq.ft"
  totalPrice: number;
  belowMinOrder: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Shared estimate engine: tile-type / pricing-mode aware, with wastage. */
export function calculateEstimate(product: Product, netAreaMm2: number, wastagePercent: number): Estimate {
  const mode: PricingMode = product.pricingMode || 'PER_BOX';
  const w = Math.max(0, wastagePercent || 0);
  const areaWithWaste = netAreaMm2 * (1 + w / 100);
  const tileArea = product.tileWidth * product.tileHeight;
  const tilesPerBox = Math.max(1, product.tilesPerBox || 1);

  const tilesNeeded = tileArea > 0 ? Math.ceil(areaWithWaste / tileArea) : 0;
  const boxesNeeded = Math.ceil(tilesNeeded / tilesPerBox);

  let quantity: number;
  switch (mode) {
    case 'PER_SQFT': quantity = round2(areaWithWaste / MM2_PER_SQFT); break;
    case 'PER_SQM': quantity = round2(areaWithWaste / MM2_PER_SQM); break;
    case 'PER_RUNNING_FT': quantity = product.tileWidth > 0 ? round2(areaWithWaste / product.tileWidth / 304.8) : 0; break;
    case 'PER_PIECE': quantity = tilesNeeded; break;
    case 'PER_BOX':
    default: quantity = boxesNeeded;
  }

  const labels = PRICING_UNIT_LABEL[mode];
  const minSqft = product.minOrderArea || 0;
  return {
    totalArea: netAreaMm2,
    wastagePercent: w,
    tilesNeeded,
    boxesNeeded,
    quantity,
    unitLabel: quantity === 1 ? labels.singular : labels.plural,
    totalPrice: quantity * product.boxPrice,
    belowMinOrder: minSqft > 0 && netAreaMm2 / MM2_PER_SQFT < minSqft,
  };
}

export const STOCK_BADGE: Record<string, { label: string; cls: string }> = {
  IN_STOCK: { label: 'In Stock', cls: 'bg-emerald-100 text-emerald-700' },
  LOW_STOCK: { label: 'Low Stock', cls: 'bg-amber-100 text-amber-700' },
  OUT_OF_STOCK: { label: 'Out of Stock', cls: 'bg-rose-100 text-rose-700' },
  MADE_TO_ORDER: { label: 'Made to Order', cls: 'bg-sky-100 text-sky-700' },
  ON_REQUEST: { label: 'Available on Request', cls: 'bg-slate-100 text-slate-600' },
};

export const TILE_TYPE_LABEL: Record<string, string> = {
  BOXED: 'Boxed', CUSTOMIZED: 'Customized', IMPORTED: 'Imported',
};

/** Build a WhatsApp quote message + link. */
export function buildWhatsAppLink(
  phone: string,
  shopName: string,
  lines: { name: string; qty: string; price: number }[],
  total: number,
  customer?: { name?: string }
): string {
  const body = [
    `*Estimate request — ${shopName}*`,
    customer?.name ? `Name: ${customer.name}` : '',
    '',
    ...lines.map((l, i) => `${i + 1}. ${l.name}\n   ${l.qty} = PKR ${Math.round(l.price).toLocaleString()}`),
    '',
    `*Total: PKR ${Math.round(total).toLocaleString()}*`,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(body)}`;
}
