export type ProductStatus = 'active' | 'draft' | 'archived';

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'card' | 'bank_transfer' | 'cod';
export type PaymentStatus = 'paid' | 'pending_verification' | 'cod_pending' | 'refunded';
export type CustomerTier = 'standard' | 'vip' | 'wholesale';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  brand: string;
  price: number;
  compareAtPrice: number;
  stock: number;
  description: string;
  imageUrl: string;
  visualKey: string;
  variants: string[];
  featured: boolean;
  status: ProductStatus;
  lastOrderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  shippingAddress: string;
  city: string;
  country: string;
  tier: CustomerTier;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  email: string;
  addedAt?: unknown;
}

export interface Order {
  id: string;
  trackingCode: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  country: string;
  paymentMethod: PaymentMethod;
  paymentSummary: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  carrier: string;
  statusNote: string;
  estimatedDelivery: string;
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  itemCount: number;
  primaryItemName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  id: string;
  customerId: string;
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  variant: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl: string;
  visualKey: string;
}

export interface OrderTracker {
  trackingCode: string;
  orderId: string;
  customerId: string;
  status: OrderStatus;
  statusNote: string;
  carrier: string;
  estimatedDelivery: string;
  cityRegion: string;
  itemCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  variant: string;
  quantity: number;
}

export const ORDER_STATUS_STEPS: {
  key: Exclude<OrderStatus, 'cancelled'>;
  label: string;
  description: string;
}[] = [
  { key: 'placed', label: 'Order Placed', description: 'Order received and queued for verification' },
  { key: 'confirmed', label: 'Confirmed', description: 'Payment & stock verified by Comfort Empire' },
  { key: 'packed', label: 'Packed & QC', description: 'Inspected, wrapped, and sealed for dispatch' },
  { key: 'shipped', label: 'Shipped', description: 'Handed over to carrier hub for transit' },
  { key: 'out_for_delivery', label: 'Out for Delivery', description: 'Courier en route to your destination' },
  { key: 'delivered', label: 'Delivered', description: 'Package signed and received' },
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Order Placed',
  confirmed: 'Confirmed',
  packed: 'Packed & QC',
  shipped: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  card: 'Encrypted Card Payment',
  bank_transfer: 'Instant Bank Transfer',
  cod: 'Cash on Delivery',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: 'Paid',
  pending_verification: 'Awaiting Transfer Verification',
  cod_pending: 'Collect on Delivery',
  refunded: 'Refunded',
};

export const SCHEMA_LIMITS = {
  ID_MAX: 64,
  NAME_MAX: 120,
  CAT_NAME_MAX: 60,
  CAT_DESC_MAX: 280,
  SKU_MAX: 40,
  BRAND_MAX: 60,
  DESC_MAX: 1500,
  URL_MAX: 100000,
  VARIANT_MAX: 40,
  VARIANTS_COUNT_MAX: 12,
  PHONE_MAX: 40,
  ADDRESS_MAX: 300,
  CITY_MAX: 80,
  COUNTRY_MAX: 80,
  NOTE_MAX: 280,
  CUSTOMER_NOTES_MAX: 500,
  CARRIER_MAX: 80,
  ETA_MAX: 60,
} as const;

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const SLUG_REGEX = /^[a-z0-9_-]+$/;
export const TRACKING_REGEX = /^CE-[A-Z0-9]{5,12}$/;

export const FREE_SHIPPING_THRESHOLD = 250;
export const FLAT_SHIPPING_FEE = 18;

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'category';
}

export function sanitizeId(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 64) || `item_${Date.now()}`;
}
