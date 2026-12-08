export type MenuCategory =
  | 'Makanan Utama'
  | 'Kopi & Minuman'
  | 'Pastry & Camilan'
  | 'Kemasan / Pantry';

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  stock: number;
  unit: string;
  imageUrl: string;
  isAvailable: boolean;
  featured: boolean;
  updatedAt: string;
}

export type PaymentMethod =
  | 'QRIS'
  | 'Virtual Account'
  | 'E-Wallet'
  | 'Tunai / Kasir';

export type PaymentStatus =
  | 'Menunggu Pembayaran'
  | 'Lunas'
  | 'Dibatalkan';

export type OrderStatus =
  | 'Pesanan Baru'
  | 'Diproses'
  | 'Siap Diambil'
  | 'Selesai'
  | 'Dibatalkan';

export type OrderType =
  | 'Makan di Tempat'
  | 'Ambil Sendiri'
  | 'Kirim Kurir';

export interface OrderItem {
  menuId: string;
  name: string;
  price: number;
  qty: number;
  imageUrl: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  buyerUid?: string;
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  tableOrAddress: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  serviceFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  virtualAccountNumber?: string;
  qrisPayload?: string;
  paidAt?: string;
  orderStatus: OrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  menuId: string;
  menuName: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  actorUid?: string;
  orderId?: string;
  timestamp: string;
}

export interface StoreSettings {
  storeName: string;
  subtitle: string;
  isOpen: boolean;
  serviceFeePercent: number;
  qrisMerchantName: string;
  qrisImageUrl?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  ewalletProvider?: string;
  ewalletNumber?: string;
  ewalletAccountName?: string;
  enabledPaymentMethods?: PaymentMethod[];
}

export interface StoreSnapshot {
  menuItems: MenuItem[];
  orders: Order[];
  stockMovements: StockMovement[];
  storeSettings: StoreSettings;
  connectedClients: number;
}

export interface AdminAuthStatus {
  needsSetup: boolean;
  authenticated: boolean;
}

export interface AdminAccessEntry {
  email: string;
  role: 'owner' | 'admin';
  addedBy: string;
  createdAt: string;
}

export type CleanupRetentionDays = 7 | 30 | 90 | 0;

export interface CleanupOptions {
  retentionDays: CleanupRetentionDays;
  includeStockMovements: boolean;
  cleanUnusedUploads: boolean;
}

export interface CleanupPreviewResult {
  matchingOrders: number;
  matchingMovements: number;
  unusedUploadCount: number;
  unusedUploadBytes: number;
  activeProtectedOrders: number;
}

export interface CleanupExecutionResult {
  ok: boolean;
  deletedOrders: number;
  deletedMovements: number;
  deletedUploads: number;
  freedBytes: number;
  remainingOrders: number;
}

export type WsServerEvent =
  | { type: 'sync:init'; payload: StoreSnapshot }
  | { type: 'menu:created'; payload: MenuItem }
  | { type: 'menu:updated'; payload: MenuItem }
  | { type: 'menu:deleted'; payload: { id: string } }
  | { type: 'stock:updated'; payload: { menuItem: MenuItem; movement: StockMovement } }
  | { type: 'order:created'; payload: Order }
  | { type: 'order:updated'; payload: Order }
  | { type: 'settings:updated'; payload: StoreSettings }
  | { type: 'presence:update'; payload: { connectedClients: number } };
