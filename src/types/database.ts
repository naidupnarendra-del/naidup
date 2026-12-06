export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Other';
export type PaymentStatus = 'paid' | 'partially_paid' | 'unpaid';
export type SaleStatus = 'draft' | 'confirmed' | 'cancelled' | 'returned';
export type PurchaseStatus = 'draft' | 'ordered' | 'received' | 'cancelled';
export type ProductStatus = 'active' | 'inactive';
export type AdjustmentType = 'Stock In' | 'Stock Out' | 'Correction';
export type StockMovementType =
  | 'stock_in'
  | 'stock_out'
  | 'correction'
  | 'sale'
  | 'sale_return'
  | 'sale_cancel'
  | 'purchase_receive'
  | 'purchase_cancel'
  | 'opening';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Business {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  gstin: string | null;
  logo_url: string | null;
  currency: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessUser {
  id: string;
  business_id: string;
  user_id: string;
  role: 'owner' | 'manager' | 'staff';
  is_active: boolean;
}

export interface BusinessSettings {
  id: string;
  business_id: string;
  invoice_prefix: string;
  po_prefix: string;
  invoice_footer: string;
  default_tax_rate: number;
  default_min_stock: number;
  enable_low_stock_alerts: boolean;
  default_currency: string;
  compact_product_table: boolean;
}

export interface Category {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  product_count?: number;
}

export interface Supplier {
  id: string;
  business_id: string;
  supplier_code: string;
  name: string;
  company_name: string | null;
  contact_person: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  business_id: string;
  customer_code: string;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  registration_date: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  business_id: string;
  product_code: string;
  name: string;
  sku: string;
  barcode: string | null;
  image_url: string | null;
  category_id: string | null;
  brand: string | null;
  description: string | null;
  purchase_price: number;
  selling_price: number;
  opening_stock: number;
  current_stock: number;
  min_stock_level: number;
  supplier_id: string | null;
  status: ProductStatus;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  category?: { id: string; name: string } | null;
  supplier?: { id: string; name: string } | null;
}

export interface SaleItem {
  id: string;
  business_id: string;
  sale_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  line_total: number;
}

export interface Sale {
  id: string;
  business_id: string;
  invoice_number: string;
  customer_id: string | null;
  sale_date: string;
  status: SaleStatus;
  subtotal: number;
  discount: number;
  tax: number;
  grand_total: number;
  amount_paid: number;
  due_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  notes: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  customer?: Customer | null;
  sale_items?: SaleItem[];
}

export interface PurchaseItem {
  id: string;
  business_id: string;
  purchase_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  purchase_price: number;
  line_total: number;
}

export interface Purchase {
  id: string;
  business_id: string;
  po_number: string;
  supplier_id: string | null;
  purchase_date: string;
  status: PurchaseStatus;
  subtotal: number;
  discount: number;
  tax: number;
  total_amount: number;
  amount_paid: number;
  due_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  notes: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  supplier?: Supplier | null;
  purchase_items?: PurchaseItem[];
}

export interface Payment {
  id: string;
  business_id: string;
  payment_number: string;
  party_type: 'customer' | 'supplier';
  customer_id: string | null;
  supplier_id: string | null;
  sale_id: string | null;
  purchase_id: string | null;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_note: string | null;
  is_advance: boolean;
  is_demo: boolean;
  created_at: string;
  customer?: { full_name: string } | null;
  supplier?: { name: string } | null;
  sale?: { invoice_number: string } | null;
  purchase?: { po_number: string } | null;
}

export interface StockMovement {
  id: string;
  business_id: string;
  product_id: string;
  movement_type: StockMovementType;
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reference_type: string | null;
  reference_id: string | null;
  reason: string;
  notes: string | null;
  movement_date: string;
  is_demo: boolean;
  created_at: string;
  product?: { id: string; name: string; sku: string } | null;
}

export interface AppNotification {
  id: string;
  business_id: string;
  type: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
  is_read: boolean;
  reference_type: string | null;
  reference_id: string | null;
  created_at: string;
}
