export type UserRole = 'customer' | 'shop_owner';

export interface UserProfile {
  id: string;
  phone: string;
  full_name: string;
  email?: string | null;
  role: UserRole | null;
  avatar_url?: string | null;
  shop_name?: string | null;
  is_admin?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AuthSession {
  user: {
    id: string;
    phone: string;
    email?: string;
  };
  profile: UserProfile | null;
  isDemo?: boolean;
}

export interface OtpState {
  phone: string;
  formattedPhone: string;
  sentAt: number;
  testOtp?: string;
}

// ----------------------------------------------------
// Phase 2: Shops, Prices, and Location Types
// ----------------------------------------------------

export type ShopStatus = 'pending' | 'approved' | 'rejected';

export interface ShopPriceItem {
  id?: string;
  shop_id?: string;
  item_key: string;
  label: string;
  category: 'bw' | 'color' | 'extra';
  price: number;
  is_enabled: boolean;
  unit: string;
}

export interface Shop {
  id: string;
  owner_id: string;
  name: string;
  phone: string;
  address: string;
  pincode: string;
  latitude: number;
  longitude: number;
  opens_at: string; // e.g. "09:00"
  closes_at: string; // e.g. "21:30"
  working_days: string[]; // ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  is_open: boolean;
  gst_number?: string | null;
  photos: string[];
  status: ShopStatus;
  rating?: number;
  review_count?: number;
  created_at?: string;
  // Computed client-side or from PostGIS RPC
  distance_km?: number;
  starting_price?: number;
  // Phase 4: KYC & Linked Account
  razorpay_account_id?: string | null;
  kyc_status?: KycStatus;
  legal_business_name?: string | null;
  pan_number?: string | null;
  bank_account_number?: string | null;
  bank_ifsc?: string | null;
  // Phase 5: Real-time Presence & Dynamic Reviews
  last_seen_at?: string | null;
  avg_rating?: number;
  rating_count?: number;
  prices?: ShopPriceItem[];
}

export interface UserCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  source?: 'gps' | 'manual' | 'preset';
  areaName?: string;
}

export type ShopSortOption = 'nearest' | 'cheapest' | 'rating';

// ----------------------------------------------------
// Phase 3: Orders, Files, and Print Options
// ----------------------------------------------------

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'accepted'
  | 'printing'
  | 'ready'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export type ColorMode = 'bw' | 'color';
export type PaperSize = 'a4' | 'a3';
export type PrintSides = 'single' | 'double';

export interface OrderFileItem {
  id: string;
  file?: File;
  file_path: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  page_count: number;
  page_count_verified: boolean;
  color_mode: ColorMode;
  paper_size: PaperSize;
  sides: PrintSides;
  copies: number;
  page_range: string;
  line_total?: number;
  upload_progress?: number;
  upload_status?: 'idle' | 'uploading' | 'done' | 'error';
  error_message?: string;
  preview_url?: string;
  upload_token?: string;
}

export interface OrderExtraItem {
  item_key: string;
  label: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface PriceBreakdownFile {
  file_id: string;
  item_key: string;
  pages: number;
  copies: number;
  unit_price: number;
  line_total: number;
}

export interface PriceBreakdownExtra {
  item_key: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface PriceCalculationResult {
  shop_id: string;
  shop_name: string;
  subtotal: number;
  platform_fee: number;
  total: number;
  files_breakdown: PriceBreakdownFile[];
  extras_breakdown: PriceBreakdownExtra[];
  price_snapshot: Record<string, number>;
}

export interface Order {
  id: string;
  customer_id: string;
  shop_id: string;
  shop_name?: string;
  status: OrderStatus;
  subtotal: number;
  platform_fee: number;
  total: number;
  note?: string;
  price_snapshot?: Record<string, number>;
  created_at: string;
  updated_at: string;
  files?: OrderFileItem[];
  extras?: OrderExtraItem[];
  // Phase 5: Pickup, Expiry & Estimated Time
  pickup_otp?: string | null;
  pickup_otp_hash?: string | null;
  pickup_otp_attempts?: number;
  pickup_locked_until?: string | null;
  ready_at?: string | null;
  completed_at?: string | null;
  files_deleted_at?: string | null;
  estimated_ready_at?: string | null;
}

// ----------------------------------------------------
// Phase 4: Payments, Refunds, Transfers, and KYC Types
// ----------------------------------------------------

export type PaymentStatus = 'created' | 'captured' | 'failed' | 'refunded';
export type TransferStatus = 'created' | 'on_hold' | 'released' | 'reversed';
export type RefundStatus = 'initiated' | 'processed' | 'failed';
export type KycStatus = 'not_started' | 'pending' | 'activated' | 'rejected';

export interface Payment {
  id: string;
  order_id: string;
  razorpay_order_id: string;
  razorpay_payment_id?: string | null;
  amount: number;
  currency: string;
  method?: string | null;
  status: PaymentStatus;
  failure_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Refund {
  id: string;
  payment_id: string;
  order_id: string;
  razorpay_refund_id?: string | null;
  amount: number;
  reason?: string | null;
  status: RefundStatus;
  created_at: string;
}

export interface Transfer {
  id: string;
  payment_id: string;
  shop_id: string;
  razorpay_transfer_id?: string | null;
  amount: number;
  status: TransferStatus;
  released_at?: string | null;
  created_at: string;
}

export interface ShopPayoutDetails {
  id: string;
  name: string;
  razorpay_account_id?: string | null;
  kyc_status: KycStatus;
  legal_business_name?: string | null;
  pan_number?: string | null;
  bank_account_number?: string | null;
  bank_ifsc?: string | null;
}

// ----------------------------------------------------
// Phase 5: Real-time, Presence, Auditing & Reviews Types
// ----------------------------------------------------

export type NotificationType =
  | 'order_new'
  | 'order_status'
  | 'order_timeout'
  | 'refund'
  | 'system';

export interface NotificationItem {
  id: string;
  user_id: string;
  order_id?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  read_at?: string | null;
  created_at: string;
}

export interface DeviceToken {
  user_id: string;
  fcm_token: string;
  platform: 'android' | 'ios' | 'web';
  updated_at: string;
}

export interface OrderAccessLog {
  id: string;
  order_id: string;
  actor_id: string;
  actor_role: string;
  action: 'view' | 'download' | 'print';
  file_id?: string | null;
  ip_address?: string | null;
  created_at: string;
}

export interface ReviewItem {
  id: string;
  order_id: string;
  customer_id: string;
  shop_id: string;
  rating: number; // 1 to 5
  comment?: string | null;
  created_at: string;
}

export interface PickupVerificationResult {
  success: boolean;
  order_id?: string;
  status?: string;
  error?: string;
  message?: string;
  attempts_left?: number;
  locked_until?: string;
}


