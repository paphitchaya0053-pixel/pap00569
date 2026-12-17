export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  requestId: string;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  requestId: string;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export type UserRole = 'customer' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
  };
}

export interface ConsentRecord {
  id: string;
  consentType: 'terms_of_service' | 'privacy_policy' | 'marketing_email' | 'analytics';
  policyVersion: string;
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
  recordedAt: string;
}

export interface Address {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  subdistrict: string;
  district: string;
  province: string;
  postalCode: string;
  countryCode: string;
  isDefault: boolean;
}

export interface Category {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface ProductListItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageKey: string | null;
  imageUrl: string | null;
  category: { id: string; slug: string; name: string };
  minPriceMinor: number;
  maxPriceMinor: number;
  availableQty: number;
  avgRating: number | null;
  reviewCount: number;
}

export interface ProductSku {
  id: string;
  skuCode: string;
  attributes: Record<string, unknown>;
  priceMinor: number;
  currency: string;
  availableQty: number;
}

export interface ProductDetail extends Omit<ProductListItem, 'minPriceMinor' | 'maxPriceMinor' | 'availableQty'> {
  skus: ProductSku[];
}

export interface ReviewItem {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  imageKey: string | null;
  imageUrl: string | null;
  createdAt: string;
}

export interface CartItem {
  skuId: string;
  productId: string;
  productName: string;
  skuCode: string;
  attributes: Record<string, unknown>;
  unitPriceMinor: number;
  currency: string;
  quantity: number;
  lineTotalMinor: number;
  availableQty: number;
}

export interface CartSummary {
  currency: string;
  items: CartItem[];
  appliedCoupon: { code: string; discountMinor: number } | null;
  pricing: {
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    taxMinor: number;
    totalMinor: number;
  };
}

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export interface OrderItem {
  id: string;
  skuId: string;
  productName: string;
  skuCode: string;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  currency: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  shippingAddress: Record<string, unknown>;
  expiresAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  items: OrderItem[];
}

export interface CheckoutSessionResult {
  paymentId: string;
  orderId: string;
  provider: string;
  amountMinor: number;
  currency: string;
  status: string;
  checkoutUrl: string;
}

export interface OrderPaymentStatus {
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  totalMinor: number;
  currency: string;
  paidAt: string | null;
  payment: {
    id: string;
    provider: string;
    status: string;
    failureCode: string | null;
    paidAt: string | null;
  } | null;
}
