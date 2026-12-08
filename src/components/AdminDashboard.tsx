import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardList,
  Package,
  History,
  Settings,
  Store,
  Plus,
  Minus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Pencil,
  Trash2,
  LogOut,
  Upload,
  QrCode,
  Download,
  FileSpreadsheet,
  HardDrive,
  CalendarClock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  AdminAccessEntry,
  CleanupExecutionResult,
  CleanupOptions,
  CleanupPreviewResult,
  CleanupRetentionDays,
  MenuItem,
  Order,
  OrderStatus,
  PaymentMethod,
  StockMovement,
  StoreSettings,
} from '../types';
import type { ConnectionState } from '../hooks/useRealtimeStore';
import { compressImageFile, formatDateTime, formatRupiah } from '../utils/format';
import { MenuImage } from './MenuImage';
import { MenuFormModal } from './MenuFormModal';
import { PWAInstallButton } from './PWAInstallButton';
import { useResolvedImageUrl } from '../utils/mediaResolver';

type AdminTab = 'orders' | 'menu' | 'stock' | 'admins' | 'settings';

interface StorageInfo {
  menuCount: number;
  orderCount: number;
  uploadCount: number;
  totalUploadBytes: number;
}

interface AdminDashboardProps {
  menuItems: MenuItem[];
  orders: Order[];
  stockMovements: StockMovement[];
  storeSettings: StoreSettings;
  connectionState: ConnectionState;
  connectedClients: number;
  onExitAdmin: () => void;
  onLogout: () => Promise<void>;
  onUploadImage: (dataUrl: string, filename: string) => Promise<string>;
  onCreateMenu: (payload: Partial<MenuItem>) => Promise<MenuItem>;
  onUpdateMenu: (id: string, payload: Partial<MenuItem>) => Promise<MenuItem>;
  onAdjustStock: (
    id: string,
    opts: { delta?: number; absoluteStock?: number; reason?: string }
  ) => Promise<unknown>;
  onDeleteMenu: (id: string) => Promise<void>;
  onPayOrder: (orderId: string) => Promise<Order>;
  onUpdateOrderStatus: (
    orderId: string,
    payload: { orderStatus?: OrderStatus; paymentStatus?: Order['paymentStatus'] }
  ) => Promise<Order>;
  onUpdateSettings: (payload: Partial<StoreSettings>) => Promise<StoreSettings>;
  onGetStorageInfo: () => Promise<StorageInfo>;
  onDownloadBackup: () => Promise<Record<string, unknown>>;
  onRestoreBackup: (backupPayload: unknown) => Promise<{
    ok: boolean;
    restoredMenus: number;
    restoredOrders: number;
    restoredUploads: number;
  }>;
  onPreviewCleanup: (opts: CleanupOptions) => Promise<CleanupPreviewResult>;
  onRunCleanup: (opts: CleanupOptions) => Promise<CleanupExecutionResult>;
  adminList: AdminAccessEntry[];
  currentUserEmail?: string | null;
  onAddAdminEmail: (email: string) => Promise<void>;
  onRemoveAdminEmail: (email: string) => Promise<void>;
}

const ORDER_FILTERS: Array<'Semua' | OrderStatus> = [
  'Semua',
  'Pesanan Baru',
  'Diproses',
  'Siap Diambil',
  'Selesai',
  'Dibatalkan',
];

export function AdminDashboard({
  menuItems,
  orders,
  stockMovements,
  storeSettings,
  connectionState,
  connectedClients,
  onExitAdmin,
  onLogout,
  onUploadImage,
  onCreateMenu,
  onUpdateMenu,
  onAdjustStock,
  onDeleteMenu,
  onPayOrder,
  onUpdateOrderStatus,
  onUpdateSettings,
  onGetStorageInfo,
  onDownloadBackup,
  onRestoreBackup,
  onPreviewCleanup,
  onRunCleanup,
  adminList,
  currentUserEmail,
  onAddAdminEmail,
  onRemoveAdminEmail,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<'Semua' | OrderStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Admin access management local state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Settings local form state
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(storeSettings);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [qrisUploading, setQrisUploading] = useState(false);
  const [qrisError, setQrisError] = useState<string | null>(null);
  const qrisInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedSettingsQrisUrl = useResolvedImageUrl(settingsForm.qrisImageUrl);

  // Backup / restore / storage state
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [pendingRestorePayload, setPendingRestorePayload] = useState<{
    filename: string;
    menuCount: number;
    orderCount: number;
    uploadCount: number;
    raw: unknown;
  } | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // Periodic cleanup state
  const [cleanupDays, setCleanupDays] = useState<CleanupRetentionDays>(30);
  const [cleanupIncludeMovements, setCleanupIncludeMovements] = useState(true);
  const [cleanupUnusedUploads, setCleanupUnusedUploads] = useState(false);
  const [cleanupPreview, setCleanupPreview] = useState<CleanupPreviewResult | null>(null);
  const [cleanupConfirmOpen, setCleanupConfirmOpen] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);
  const [cleanupError, setCleanupError] = useState<string | null>(null);

  useEffect(() => {
    setSettingsForm(storeSettings);
  }, [storeSettings]);

  useEffect(() => {
    if (activeTab === 'settings') {
      onGetStorageInfo()
        .then(setStorageInfo)
        .catch(() => {});
    }
  }, [activeTab, menuItems.length, orders.length, onGetStorageInfo]);

  useEffect(() => {
    if (activeTab !== 'settings') return;
    let active = true;
    onPreviewCleanup({
      retentionDays: cleanupDays,
      includeStockMovements: cleanupIncludeMovements,
      cleanUnusedUploads: cleanupUnusedUploads,
    })
      .then((res) => {
        if (active) setCleanupPreview(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [
    activeTab,
    cleanupDays,
    cleanupIncludeMovements,
    cleanupUnusedUploads,
    orders.length,
    stockMovements.length,
    menuItems.length,
    onPreviewCleanup,
  ]);

  const metrics = useMemo(() => {
    const paidRevenue = orders
      .filter((o) => o.paymentStatus === 'Lunas' && o.orderStatus !== 'Dibatalkan')
      .reduce((sum, o) => sum + o.total, 0);
    const activeOrders = orders.filter(
      (o) => o.orderStatus !== 'Selesai' && o.orderStatus !== 'Dibatalkan'
    ).length;
    const unpaidOrders = orders.filter(
      (o) => o.paymentStatus === 'Menunggu Pembayaran' && o.orderStatus !== 'Dibatalkan'
    ).length;
    const lowStockMenus = menuItems.filter((m) => m.stock <= 5).length;

    return { paidRevenue, activeOrders, unpaidOrders, lowStockMenus };
  }, [orders, menuItems]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus = orderFilter === 'Semua' || o.orderStatus === orderFilter;
      const matchQuery =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [orders, orderFilter, searchQuery]);

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [menuItems, searchQuery]);

  const handleSaveMenu = async (payload: Partial<MenuItem>, editingId?: string) => {
    if (editingId) {
      await onUpdateMenu(editingId, payload);
    } else {
      await onCreateMenu(payload);
    }
  };

  const handleQuickStock = async (item: MenuItem, delta: number) => {
    setActionBusyId(item.id);
    try {
      await onAdjustStock(item.id, {
        delta,
        reason: delta > 0 ? 'Restok Cepat Admin' : 'Pengurangan Stok Admin',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrisError(null);
    await onUpdateSettings(settingsForm);
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2500);
  };

  const activePaymentMethods: PaymentMethod[] =
    settingsForm.enabledPaymentMethods && settingsForm.enabledPaymentMethods.length > 0
      ? settingsForm.enabledPaymentMethods
      : ['QRIS', 'Virtual Account', 'E-Wallet', 'Tunai / Kasir'];

  const togglePaymentMethod = (method: PaymentMethod) => {
    const exists = activePaymentMethods.includes(method);
    if (exists && activePaymentMethods.length <= 1) {
      setQrisError('Minimal harus ada 1 metode pembayaran yang aktif.');
      return;
    }
    setQrisError(null);
    const nextMethods = exists
      ? activePaymentMethods.filter((m) => m !== method)
      : [...activePaymentMethods, method];
    setSettingsForm((s) => ({ ...s, enabledPaymentMethods: nextMethods }));
  };

  const handleQrisFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrisError(null);
    if (!file.type.startsWith('image/')) {
      setQrisError('Pilih file gambar barcode QRIS (JPG, PNG, WEBP).');
      return;
    }
    setQrisUploading(true);
    try {
      const compressed = await compressImageFile(file, 1000);
      const imageUrl = await onUploadImage(compressed, `qris_${file.name}`);
      const next = { ...settingsForm, qrisImageUrl: imageUrl };
      setSettingsForm(next);
      await onUpdateSettings({ qrisImageUrl: imageUrl });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch (err) {
      setQrisError(err instanceof Error ? err.message : 'Gagal mengunggah gambar QRIS.');
    } finally {
      setQrisUploading(false);
      if (qrisInputRef.current) qrisInputRef.current.value = '';
    }
  };

  const handleClearQrisImage = async () => {
    setQrisError(null);
    const next = { ...settingsForm, qrisImageUrl: '' };
    setSettingsForm(next);
    await onUpdateSettings({ qrisImageUrl: '' });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2500);
  };

  const handleDownloadBackupFile = async () => {
    setBackupError(null);
    setBackupNotice(null);
    setBackupBusy(true);
    try {
      const payload = await onDownloadBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `kalarasa-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupNotice('File backup lengkap (data & foto) berhasil diunduh.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Gagal mengunduh file backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);
    setBackupNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        data?: { menuItems?: unknown[]; orders?: unknown[] };
        embeddedUploads?: Record<string, string>;
      };
      if (!parsed.data || !Array.isArray(parsed.data.menuItems) || !Array.isArray(parsed.data.orders)) {
        setBackupError('File bukan format backup Kala Rasa yang valid.');
        return;
      }
      setPendingRestorePayload({
        filename: file.name,
        menuCount: parsed.data.menuItems.length,
        orderCount: parsed.data.orders.length,
        uploadCount: parsed.embeddedUploads ? Object.keys(parsed.embeddedUploads).length : 0,
        raw: parsed,
      });
    } catch {
      setBackupError('File backup tidak dapat dibaca. Pastikan memilih file .json hasil unduhan backup.');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestorePayload) return;
    setBackupError(null);
    setBackupNotice(null);
    setRestoreBusy(true);
    try {
      const result = await onRestoreBackup(pendingRestorePayload.raw);
      setPendingRestorePayload(null);
      const freshStorage = await onGetStorageInfo();
      setStorageInfo(freshStorage);
      setBackupNotice(
        `Berhasil dipulihkan: ${result.restoredMenus} menu, ${result.restoredOrders} pesanan, dan ${result.restoredUploads} foto.`
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Gagal memulihkan data backup.');
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleConfirmCleanup = async () => {
    setCleanupError(null);
    setCleanupNotice(null);
    setCleanupBusy(true);
    try {
      const result = await onRunCleanup({
        retentionDays: cleanupDays,
        includeStockMovements: cleanupIncludeMovements,
        cleanUnusedUploads: cleanupUnusedUploads,
      });
      setCleanupConfirmOpen(false);
      const [freshStorage, freshPreview] = await Promise.all([
        onGetStorageInfo(),
        onPreviewCleanup({
          retentionDays: cleanupDays,
          includeStockMovements: cleanupIncludeMovements,
          cleanUnusedUploads: cleanupUnusedUploads,
        }),
      ]);
      setStorageInfo(freshStorage);
      setCleanupPreview(freshPreview);
      const freedMb = (result.freedBytes / (1024 * 1024)).toFixed(2);
      setCleanupNotice(
        `Pembersihan selesai: ${result.deletedOrders} transaksi, ${result.deletedMovements} log stok, dan ${result.deletedUploads} foto tak terpakai (${freedMb} MB) dihapus.`
      );
    } catch (err) {
      setCleanupError(err instanceof Error ? err.message : 'Gagal membersihkan data periodik.');
    } finally {
      setCleanupBusy(false);
    }
  };

  const handleExportCsv = () => {
    const escapeCell = (val: string | number) => {
      const s = String(val ?? '');
      if (/[",\n\r]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const headers = [
      'No. Pesanan',
      'Waktu',
      'Nama Pembeli',
      'No. WhatsApp',
      'Layanan',
      'Meja / Alamat',
      'Item Pesanan',
      'Metode Pembayaran',
      'Status Pembayaran',
      'Status Pesanan',
      'Subtotal (Rp)',
      'Biaya Layanan (Rp)',
      'Total (Rp)',
    ];

    const rows = orders.map((o) => [
      o.orderNumber,
      formatDateTime(o.createdAt),
      o.customerName,
      o.customerPhone,
      o.orderType,
      o.tableOrAddress,
      o.items.map((it) => `${it.qty}x ${it.name}`).join('; '),
      o.paymentMethod,
      o.paymentStatus,
      o.orderStatus,
      o.subtotal,
      o.serviceFee,
      o.total,
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-penjualan-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminNotice(null);
    if (!newAdminEmail.trim()) return;
    setAdminBusy(true);
    try {
      await onAddAdminEmail(newAdminEmail);
      setAdminNotice(`Email ${newAdminEmail.trim().toLowerCase()} berhasil ditambahkan sebagai Admin.`);
      setNewAdminEmail('');
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Gagal menambah email admin.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleDeleteAdminEmail = async (email: string) => {
    setAdminError(null);
    setAdminNotice(null);
    setAdminBusy(true);
    try {
      await onRemoveAdminEmail(email);
      setAdminNotice(`Akses admin untuk ${email} telah dihapus.`);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Gagal menghapus akses admin.');
    } finally {
      setAdminBusy(false);
    }
  };

  const tabTitles: Record<AdminTab, string> = {
    orders: 'Pesanan Real-Time',
    menu: 'Menu, Foto & Stok',
    stock: 'Riwayat Mutasi Stok',
    admins: 'Manajemen Login Admin',
    settings: 'Pengaturan Toko',
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F7F8FA] text-neutral-900">
      {/* Left Sidebar (256px desktop) */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-neutral-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between lg:block">
            <div>
              <p className="font-display text-lg font-semibold text-neutral-900">
                {storeSettings.storeName}
              </p>
              <p className="text-xs text-neutral-500 mt-0.5">Konsol Kasir &amp; Inventaris</p>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <button
                type="button"
                onClick={onExitAdmin}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-medium text-neutral-800"
              >
                Etalase
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="px-3 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700"
              >
                Keluar
              </button>
            </div>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                setSearchQuery('');
              }}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'orders'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList className="w-4 h-4" />
                <span>Pesanan Masuk</span>
              </span>
              <span className="font-mono-tabular text-xs opacity-80">{metrics.activeOrders}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('menu');
                setSearchQuery('');
              }}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'menu'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Package className="w-4 h-4" />
                <span>Menu &amp; Foto</span>
              </span>
              <span className="font-mono-tabular text-xs opacity-80">{menuItems.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('stock');
                setSearchQuery('');
              }}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'stock'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <History className="w-4 h-4" />
                <span>Mutasi Stok</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('admins');
                setAdminError(null);
                setAdminNotice(null);
              }}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'admins'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Akses Admin</span>
              </span>
              <span className="font-mono-tabular text-xs opacity-80">{adminList.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsForm(storeSettings);
                setActiveTab('settings');
              }}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Settings className="w-4 h-4" />
                <span>Pengaturan Toko</span>
              </span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-neutral-200 space-y-2">
          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-sm font-medium text-neutral-800 hover:bg-neutral-50 transition-colors flex items-center justify-center gap-2"
          >
            <Store className="w-4 h-4" />
            <span>Lihat Etalase Pembeli</span>
          </button>
          <PWAInstallButton variant="admin" storeName={storeSettings.storeName} />
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-4 py-2 rounded-lg text-xs font-medium text-neutral-600 hover:text-red-700 hover:bg-red-50 transition-colors flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Sesi Admin</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="bg-white border-b border-neutral-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs text-neutral-500">Dasbor Admin</span>
            <span className="text-xs text-neutral-300">/</span>
            <h1 className="text-base font-semibold text-neutral-900">{tabTitles[activeTab]}</h1>
          </div>

          <div className="flex items-center gap-4">
            {/* Live WebSocket Telemetry (explicitly reserved for genuine WS connection state) */}
            <div className="flex items-center gap-2 text-xs text-neutral-600">
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionState === 'connected'
                    ? 'bg-emerald-600'
                    : connectionState === 'connecting'
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-red-600'
                }`}
              />
              <span className="whitespace-nowrap">
                {connectionState === 'connected'
                  ? 'Sinkron Cloud Real-Time'
                  : connectionState === 'connecting'
                  ? 'Menghubungkan...'
                  : 'Koneksi Terputus'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingMenu(null);
                setMenuModalOpen(true);
              }}
              className="px-4 py-2 rounded-lg bg-[#114B36] text-white text-xs font-semibold hover:bg-[#0D3B2A] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Menu</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 space-y-6 max-w-[1280px] w-full mx-auto">
          {/* 4-column flat KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Pendapatan Lunas</p>
              <p className="text-xl font-bold text-neutral-900 font-mono-tabular mt-1.5">
                {formatRupiah(metrics.paidRevenue)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Pesanan Aktif</p>
              <p className="text-xl font-bold text-neutral-900 font-mono-tabular mt-1.5">
                {metrics.activeOrders}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Menunggu Bayar</p>
              <p className="text-xl font-bold text-amber-700 font-mono-tabular mt-1.5">
                {metrics.unpaidOrders}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Stok Menipis (≤ 5)</p>
              <p className="text-xl font-bold text-neutral-900 font-mono-tabular mt-1.5">
                {metrics.lowStockMenus} menu
              </p>
            </div>
          </div>

          {/* TAB 1: ORDERS */}
          {activeTab === 'orders' && (
            <section className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-neutral-200/70 rounded-lg overflow-x-auto">
                  {ORDER_FILTERS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        orderFilter === st
                          ? 'bg-white text-neutral-900 shadow-xs'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari #KR atau nama..."
                    className="w-full md:w-64 pl-9 pr-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-[#114B36]"
                  />
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-xl border border-neutral-200 p-12 text-center">
                  <p className="text-sm font-medium text-neutral-900">Belum ada pesanan pada filter ini</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Pesanan baru dari etalase pelanggan akan muncul seketika di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((order) => {
                    const isCancelled = order.orderStatus === 'Dibatalkan';
                    const isCompleted = order.orderStatus === 'Selesai';
                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-xl border border-neutral-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                      >
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                            <span className="font-mono-tabular font-semibold text-neutral-900">
                              #{order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDateTime(order.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {order.orderType} ({order.tableOrAddress})
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline gap-3">
                            <h3 className="text-base font-semibold text-neutral-900">
                              {order.customerName}
                            </h3>
                            <span className="text-xs text-neutral-500 font-mono-tabular">
                              {order.customerPhone}
                            </span>
                          </div>

                          <div className="text-xs text-neutral-700 space-y-1">
                            {order.items.map((it) => (
                              <span key={it.menuId} className="inline-block mr-4">
                                <strong className="font-mono-tabular">{it.qty}x</strong> {it.name}
                              </span>
                            ))}
                          </div>

                          {order.notes && (
                            <p className="text-xs text-neutral-500">Catatan: {order.notes}</p>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0 border-t lg:border-t-0 pt-4 lg:pt-0 border-neutral-100">
                          <div className="lg:text-right">
                            <p className="text-base font-bold text-neutral-900 font-mono-tabular">
                              {formatRupiah(order.total)}
                            </p>
                            <div className="flex items-center lg:justify-end gap-1.5 mt-0.5 text-xs">
                              {order.paymentStatus === 'Lunas' ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Lunas ({order.paymentMethod})
                                </span>
                              ) : order.paymentStatus === 'Dibatalkan' ? (
                                <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Dibatalkan
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                  <Clock className="w-3.5 h-3.5" />
                                  Menunggu ({order.paymentMethod})
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {order.paymentStatus === 'Menunggu Pembayaran' && !isCancelled && (
                              <button
                                type="button"
                                onClick={() => onPayOrder(order.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#114B36] text-white text-xs font-semibold hover:bg-[#0D3B2A] whitespace-nowrap"
                              >
                                Konfirmasi Lunas
                              </button>
                            )}

                            {order.orderStatus === 'Pesanan Baru' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateOrderStatus(order.id, { orderStatus: 'Diproses' })
                                }
                                className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 whitespace-nowrap"
                              >
                                Proses Dapur
                              </button>
                            )}

                            {order.orderStatus === 'Diproses' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateOrderStatus(order.id, { orderStatus: 'Siap Diambil' })
                                }
                                className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 whitespace-nowrap"
                              >
                                Siap Diambil
                              </button>
                            )}

                            {order.orderStatus === 'Siap Diambil' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateOrderStatus(order.id, { orderStatus: 'Selesai' })
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 whitespace-nowrap"
                              >
                                Selesaikan
                              </button>
                            )}

                            {!isCancelled && !isCompleted && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateOrderStatus(order.id, { orderStatus: 'Dibatalkan' })
                                }
                                className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                              >
                                Batalkan
                              </button>
                            )}

                            {(isCancelled || isCompleted) && (
                              <span className="text-xs font-medium text-neutral-500 px-2">
                                {order.orderStatus}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 2: MENU & STOCK MANAGEMENT */}
          {activeTab === 'menu' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-neutral-900">
                    Katalog Menu &amp; Kontrol Stok Real-Time
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Unggah foto baru, ubah harga, atau tambah stok langsung dari tabel di bawah.
                  </p>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama menu..."
                    className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-[#114B36]"
                  />
                </div>
              </div>

              <div className="bg-white rounded-xl border border-neutral-200 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-200 text-xs font-medium text-neutral-500 bg-neutral-50/70">
                      <th className="py-3 px-4">Menu</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4 text-right">Harga</th>
                      <th className="py-3 px-4 text-center">Stok Real-Time</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm">
                    {filteredMenus.map((item) => {
                      const busy = actionBusyId === item.id;
                      return (
                        <tr key={item.id} className="hover:bg-neutral-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-9 rounded-md overflow-hidden bg-neutral-100 shrink-0">
                                <MenuImage
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-neutral-900 truncate max-w-[220px]">
                                  {item.name}
                                </p>
                                <p className="text-xs text-neutral-500 truncate max-w-[220px]">
                                  Satuan: {item.unit}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-xs text-neutral-600 whitespace-nowrap">
                            {item.category}
                          </td>

                          <td className="py-3 px-4 text-right font-mono-tabular font-medium text-neutral-900 whitespace-nowrap">
                            {formatRupiah(item.price)}
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                disabled={busy || item.stock <= 0}
                                onClick={() => handleQuickStock(item, -1)}
                                className="w-7 h-7 rounded border border-neutral-300 flex items-center justify-center text-neutral-700 hover:bg-neutral-100 disabled:opacity-35"
                                aria-label={`Kurangi stok ${item.name}`}
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span
                                className={`w-10 text-center font-mono-tabular font-semibold text-xs ${
                                  item.stock <= 5 ? 'text-amber-700' : 'text-neutral-900'
                                }`}
                              >
                                {item.stock}
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickStock(item, 1)}
                                className="w-7 h-7 rounded border border-neutral-300 flex items-center justify-center text-neutral-700 hover:bg-neutral-100 disabled:opacity-35"
                                aria-label={`Tambah stok ${item.name}`}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickStock(item, 5)}
                                className="px-2 h-7 rounded border border-neutral-300 text-[11px] font-mono-tabular font-medium text-neutral-700 hover:bg-neutral-100"
                              >
                                +5
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateMenu(item.id, { isAvailable: !item.isAvailable })
                              }
                              className={`text-xs font-medium underline-offset-2 hover:underline ${
                                item.isAvailable ? 'text-emerald-700' : 'text-neutral-500'
                              }`}
                            >
                              {item.isAvailable ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMenu(item);
                                  setMenuModalOpen(true);
                                }}
                                className="px-2.5 py-1.5 rounded-md border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-100 inline-flex items-center gap-1"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit / Foto</span>
                              </button>

                              {confirmDeleteId === item.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteMenu(item.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2.5 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                                >
                                  Yakin Hapus
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="p-1.5 rounded-md border border-neutral-200 text-neutral-500 hover:text-red-700 hover:border-red-200"
                                  aria-label={`Hapus ${item.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 3: STOCK MOVEMENT AUDIT LOG */}
          {activeTab === 'stock' && (
            <section className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">
                  Log Mutasi Stok Otomatis &amp; Manual
                </h2>
                <p className="text-xs text-neutral-500">
                  Setiap potongan pesanan, pembatalan, dan restok admin tercatat berurutan waktu.
                </p>
              </div>

              <div className="bg-white rounded-xl border border-neutral-200 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-200 text-xs font-medium text-neutral-500 bg-neutral-50/70">
                      <th className="py-3 px-4">Waktu</th>
                      <th className="py-3 px-4">Menu</th>
                      <th className="py-3 px-4 text-right">Perubahan</th>
                      <th className="py-3 px-4 text-right">Stok Awal</th>
                      <th className="py-3 px-4 text-right">Stok Akhir</th>
                      <th className="py-3 px-4">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm">
                    {stockMovements.map((mv) => (
                      <tr key={mv.id} className="hover:bg-neutral-50/70">
                        <td className="py-2.5 px-4 text-xs text-neutral-500 font-mono-tabular whitespace-nowrap">
                          {formatDateTime(mv.timestamp)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-neutral-900">
                          {mv.menuName}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono-tabular font-semibold ${
                            mv.delta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {mv.delta > 0 ? `+${mv.delta}` : mv.delta}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-neutral-500">
                          {mv.previousStock}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-neutral-900">
                          {mv.newStock}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-neutral-600">{mv.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 4: ADMIN ACCESS MANAGEMENT */}
          {activeTab === 'admins' && (
            <section className="max-w-xl bg-white rounded-xl border border-neutral-200 p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-neutral-900">
                  Manajemen Email Login Admin
                </h2>
                <p className="text-xs text-neutral-500 mt-1">
                  Tambahkan alamat email Google siapa saja yang diizinkan masuk ke Dasbor Admin untuk mengedit menu, stok, dan pengaturan toko.
                </p>
              </div>

              {adminError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {adminError}
                </div>
              )}

              {adminNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {adminNotice}
                </div>
              )}

              <form onSubmit={handleAddAdminSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Masukkan email Google, mis. kasir@gmail.com"
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
                />
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="px-4 py-2.5 rounded-lg bg-[#114B36] text-white text-xs font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{adminBusy ? 'Menyimpan...' : 'Tambah Admin'}</span>
                </button>
              </form>

              <div className="border border-neutral-200 rounded-lg divide-y divide-neutral-200">
                {adminList.length === 0 ? (
                  <div className="p-4 text-xs text-neutral-500 text-center">
                    Belum ada daftar email admin tersimpan.
                  </div>
                ) : (
                  adminList.map((entry) => {
                    const isSelf =
                      Boolean(currentUserEmail) &&
                      entry.email.toLowerCase() === currentUserEmail?.trim().toLowerCase();
                    const isOwner = entry.role === 'owner';
                    return (
                      <div
                        key={entry.email}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-neutral-900 truncate">
                              {entry.email}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                                isOwner
                                  ? 'bg-[#114B36]/10 text-[#114B36]'
                                  : 'bg-neutral-100 text-neutral-700'
                              }`}
                            >
                              {isOwner ? 'Admin Utama' : 'Admin'}
                            </span>
                            {isSelf && (
                              <span className="text-[11px] text-neutral-500">(Anda)</span>
                            )}
                          </div>
                          {entry.addedBy && !isOwner && (
                            <p className="text-[11px] text-neutral-500 mt-0.5">
                              Ditambahkan oleh {entry.addedBy}
                            </p>
                          )}
                        </div>

                        {!isOwner && !isSelf && (
                          <button
                            type="button"
                            disabled={adminBusy}
                            onClick={() => handleDeleteAdminEmail(entry.email)}
                            className="px-2.5 py-1.5 rounded-md border border-neutral-200 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 shrink-0"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* TAB 5: STORE SETTINGS */}
          {activeTab === 'settings' && (
            <section className="max-w-xl bg-white rounded-xl border border-neutral-200 p-6">
              <h2 className="text-base font-semibold text-neutral-900">Pengaturan Toko &amp; Kasir</h2>
              <p className="text-xs text-neutral-500 mt-1">
                Perubahan langsung berlaku di etalase pelanggan dan struk pembayaran.
              </p>

              <form onSubmit={handleSettingsSubmit} className="mt-5 space-y-4">
                <label className="flex items-center justify-between p-3.5 rounded-lg border border-neutral-200 bg-neutral-50/50 cursor-pointer">
                  <div>
                    <span className="text-sm font-medium text-neutral-900 block">
                      Status Operasional Toko
                    </span>
                    <span className="text-xs text-neutral-500">
                      {settingsForm.isOpen
                        ? 'Toko sedang buka menerima pesanan'
                        : 'Toko tutup sementara (tombol beli dinonaktifkan)'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsForm.isOpen}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, isOpen: e.target.checked }))
                    }
                    className="w-5 h-5 accent-[#114B36]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-neutral-700">Nama Toko / Brand</span>
                  <input
                    type="text"
                    value={settingsForm.storeName}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, storeName: e.target.value }))
                    }
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-neutral-700">Tagline Etalase</span>
                  <input
                    type="text"
                    value={settingsForm.subtitle}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, subtitle: e.target.value }))
                    }
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-neutral-700">Nama Merchant QRIS</span>
                    <input
                      type="text"
                      value={settingsForm.qrisMerchantName}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, qrisMerchantName: e.target.value }))
                      }
                      className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-neutral-700">Biaya Layanan (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={25}
                      value={settingsForm.serviceFeePercent}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          serviceFeePercent: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-tabular text-neutral-900 focus:outline-none focus:border-[#114B36]"
                    />
                  </label>
                </div>

                {/* Payment Methods & Accounts Configuration */}
                <div className="pt-4 border-t border-neutral-200 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900">
                      Metode &amp; Rekening Pembayaran Toko
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Aktifkan metode yang tersedia dan isi nomor rekening/tujuan pembayaran milik toko Anda sendiri (tidak ada nomor otomatis).
                    </p>
                  </div>

                  {qrisError && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      {qrisError}
                    </div>
                  )}

                  {/* 1. QRIS */}
                  <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50/70 space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <span className="text-xs font-semibold text-neutral-900 block">
                          1. QRIS Instan
                        </span>
                        <span className="text-[11px] text-neutral-500">
                          Unggah gambar barcode QRIS resmi toko Anda
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={activePaymentMethods.includes('QRIS')}
                        onChange={() => togglePaymentMethod('QRIS')}
                        className="w-4 h-4 accent-[#114B36]"
                      />
                    </label>

                    {activePaymentMethods.includes('QRIS') && (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pt-2 border-t border-neutral-200">
                        <div className="w-28 h-28 rounded-lg border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                          {resolvedSettingsQrisUrl ? (
                            <img
                              src={resolvedSettingsQrisUrl}
                              alt="Barcode QRIS Penjual"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain p-1"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-neutral-400 text-center p-2">
                              <QrCode className="w-7 h-7 mb-1" />
                              <span className="text-[10px] leading-tight">Belum ada QRIS</span>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 space-y-2.5 w-full">
                          <input
                            ref={qrisInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleQrisFileUpload}
                            className="hidden"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={qrisUploading}
                              onClick={() => qrisInputRef.current?.click()}
                              className="px-3.5 py-2 rounded-lg bg-white border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 inline-flex items-center gap-1.5"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {qrisUploading
                                  ? 'Mengunggah QRIS...'
                                  : settingsForm.qrisImageUrl
                                  ? 'Ganti Gambar QRIS'
                                  : 'Unggah Gambar QRIS'}
                              </span>
                            </button>

                            {settingsForm.qrisImageUrl && (
                              <button
                                type="button"
                                onClick={handleClearQrisImage}
                                className="px-3 py-2 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                Hapus Barcode
                              </button>
                            )}
                          </div>

                          <input
                            type="text"
                            value={settingsForm.qrisImageUrl || ''}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, qrisImageUrl: e.target.value }))
                            }
                            placeholder="Atau tempel URL gambar QRIS (/media/...)"
                            className="w-full px-3 py-1.5 rounded-lg bg-white border border-neutral-300 text-xs font-mono-tabular text-neutral-800 focus:outline-none focus:border-[#114B36]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. Transfer Bank */}
                  <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50/70 space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <span className="text-xs font-semibold text-neutral-900 block">
                          2. Transfer Bank / Virtual Account
                        </span>
                        <span className="text-[11px] text-neutral-500">
                          Pembeli transfer ke rekening bank toko Anda
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={activePaymentMethods.includes('Virtual Account')}
                        onChange={() => togglePaymentMethod('Virtual Account')}
                        className="w-4 h-4 accent-[#114B36]"
                      />
                    </label>

                    {activePaymentMethods.includes('Virtual Account') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-neutral-200">
                        <label className="block">
                          <span className="text-[11px] font-medium text-neutral-600">Nama Bank</span>
                          <input
                            type="text"
                            maxLength={60}
                            value={settingsForm.bankName || ''}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, bankName: e.target.value }))
                            }
                            placeholder="Contoh: BCA / BRI"
                            className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-[#114B36]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-neutral-600">No. Rekening</span>
                          <input
                            type="text"
                            maxLength={40}
                            value={settingsForm.bankAccountNumber || ''}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, bankAccountNumber: e.target.value }))
                            }
                            placeholder="Contoh: 1234567890"
                            className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs font-mono-tabular text-neutral-900 focus:outline-none focus:border-[#114B36]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-neutral-600">Atas Nama</span>
                          <input
                            type="text"
                            maxLength={100}
                            value={settingsForm.bankAccountHolder || ''}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, bankAccountHolder: e.target.value }))
                            }
                            placeholder="Nama pemilik rek."
                            className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-[#114B36]"
                          />
                        </label>
                        {!settingsForm.bankAccountNumber?.trim() && (
                          <p className="sm:col-span-3 text-[11px] text-amber-700">
                            Isi Nama Bank dan No. Rekening agar metode ini dapat dipilih pembeli saat checkout.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 3. E-Wallet */}
                  <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50/70 space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <span className="text-xs font-semibold text-neutral-900 block">
                          3. E-Wallet (GoPay / DANA / OVO / ShopeePay)
                        </span>
                        <span className="text-[11px] text-neutral-500">
                          Pembeli transfer ke nomor dompet digital toko Anda
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={activePaymentMethods.includes('E-Wallet')}
                        onChange={() => togglePaymentMethod('E-Wallet')}
                        className="w-4 h-4 accent-[#114B36]"
                      />
                    </label>

                    {activePaymentMethods.includes('E-Wallet') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-neutral-200">
                        <label className="block">
                          <span className="text-[11px] font-medium text-neutral-600">Jenis E-Wallet</span>
                          <input
                            type="text"
                            maxLength={60}
                            value={settingsForm.ewalletProvider || ''}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, ewalletProvider: e.target.value }))
                            }
                            placeholder="Contoh: GoPay / DANA"
                            className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-[#114B36]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-neutral-600">Nomor E-Wallet</span>
                          <input
                            type="text"
                            maxLength={40}
                            value={settingsForm.ewalletNumber || ''}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, ewalletNumber: e.target.value }))
                            }
                            placeholder="0812xxxxxxxx"
                            className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs font-mono-tabular text-neutral-900 focus:outline-none focus:border-[#114B36]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-neutral-600">Atas Nama Akun</span>
                          <input
                            type="text"
                            maxLength={100}
                            value={settingsForm.ewalletAccountName || ''}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, ewalletAccountName: e.target.value }))
                            }
                            placeholder="Nama akun penerima"
                            className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-[#114B36]"
                          />
                        </label>
                        {!settingsForm.ewalletNumber?.trim() && (
                          <p className="sm:col-span-3 text-[11px] text-amber-700">
                            Isi Jenis dan Nomor E-Wallet agar metode ini dapat dipilih pembeli saat checkout.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 4. Tunai / Kasir */}
                  <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50/70">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <span className="text-xs font-semibold text-neutral-900 block">
                          4. Tunai / Bayar di Kasir (COD)
                        </span>
                        <span className="text-[11px] text-neutral-500">
                          Pembeli bayar tunai langsung di kasir atau saat diantar kurir
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={activePaymentMethods.includes('Tunai / Kasir')}
                        onChange={() => togglePaymentMethod('Tunai / Kasir')}
                        className="w-4 h-4 accent-[#114B36]"
                      />
                    </label>
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A]"
                  >
                    Simpan Pengaturan
                  </button>
                  {settingsSaved && (
                    <span className="text-xs font-medium text-emerald-700">
                      Pengaturan &amp; QRIS tersimpan dan disinkronkan.
                    </span>
                  )}
                </div>
              </form>
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="max-w-xl bg-white rounded-xl border border-neutral-200 p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-neutral-900">
                    Cadangan Data, Ekspor Excel &amp; Pulihkan Server
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    Unduh seluruh data toko beserta foto menu ke perangkat atau Google Drive Anda, dan pulihkan kembali kapan saja jika berpindah server.
                  </p>
                </div>
                <HardDrive className="w-5 h-5 text-neutral-400 shrink-0 mt-0.5" />
              </div>

              {storageInfo && (
                <div className="grid grid-cols-3 gap-3 p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs">
                  <div>
                    <span className="text-neutral-500 block">Total Menu &amp; Pesanan</span>
                    <span className="font-mono-tabular font-semibold text-neutral-900 mt-0.5 block">
                      {storageInfo.menuCount} menu · {storageInfo.orderCount} order
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Foto Terunggah</span>
                    <span className="font-mono-tabular font-semibold text-neutral-900 mt-0.5 block">
                      {storageInfo.uploadCount} file
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Ukuran Media</span>
                    <span className="font-mono-tabular font-semibold text-neutral-900 mt-0.5 block">
                      {(storageInfo.totalUploadBytes / (1024 * 1024)).toFixed(2)} MB
                    </span>
                  </div>
                </div>
              )}

              {backupError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {backupError}
                </div>
              )}

              {backupNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {backupNotice}
                </div>
              )}

              {pendingRestorePayload && (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-3">
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Siap memulihkan dari <strong>{pendingRestorePayload.filename}</strong> ({pendingRestorePayload.menuCount} menu, {pendingRestorePayload.orderCount} pesanan, {pendingRestorePayload.uploadCount} foto). Data server saat ini akan digantikan oleh isi file backup tersebut.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={restoreBusy}
                      onClick={handleConfirmRestore}
                      className="px-3.5 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {restoreBusy ? 'Memulihkan Data...' : 'Ya, Pulihkan Sekarang'}
                    </button>
                    <button
                      type="button"
                      disabled={restoreBusy}
                      onClick={() => setPendingRestorePayload(null)}
                      className="px-3.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={handleDownloadBackupFile}
                  className="px-4 py-2.5 rounded-lg bg-[#114B36] text-white text-xs font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 inline-flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{backupBusy ? 'Menyiapkan Backup...' : 'Unduh Backup Lengkap (.json)'}</span>
                </button>

                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSelectRestoreFile}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={restoreBusy}
                  onClick={() => restoreInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 inline-flex items-center gap-2"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload &amp; Pulihkan Backup</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 inline-flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Ekspor Penjualan (.csv)</span>
                </button>
              </div>
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="max-w-xl bg-white rounded-xl border border-neutral-200 p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-neutral-900">
                    Pembersihan Data Periodik (Mingguan / Bulanan)
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    Hapus riwayat transaksi lama yang sudah selesai atau dibatalkan untuk menghemat ruang server. Daftar menu dan pesanan yang masih aktif tidak akan ikut terhapus.
                  </p>
                </div>
                <CalendarClock className="w-5 h-5 text-neutral-400 shrink-0 mt-0.5" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { days: 7 as CleanupRetentionDays, title: '> 7 Hari', sub: 'Mingguan' },
                    { days: 30 as CleanupRetentionDays, title: '> 30 Hari', sub: 'Bulanan' },
                    { days: 90 as CleanupRetentionDays, title: '> 90 Hari', sub: 'Triwulan' },
                    { days: 0 as CleanupRetentionDays, title: 'Semua Selesai', sub: 'Reset Periode' },
                  ]
                ).map((opt) => {
                  const active = cleanupDays === opt.days;
                  return (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => {
                        setCleanupDays(opt.days);
                        setCleanupConfirmOpen(false);
                        setCleanupNotice(null);
                      }}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        active
                          ? 'border-[#114B36] bg-[#114B36]/5 text-neutral-900'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      <span className="block text-xs font-semibold">{opt.title}</span>
                      <span className="block text-[11px] text-neutral-500 mt-0.5">{opt.sub}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 text-xs text-neutral-700">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={cleanupIncludeMovements}
                    onChange={(e) => {
                      setCleanupIncludeMovements(e.target.checked);
                      setCleanupConfirmOpen(false);
                    }}
                    className="w-4 h-4 accent-[#114B36]"
                  />
                  <span>Sertakan hapus log mutasi stok pada periode ini</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={cleanupUnusedUploads}
                    onChange={(e) => {
                      setCleanupUnusedUploads(e.target.checked);
                      setCleanupConfirmOpen(false);
                    }}
                    className="w-4 h-4 accent-[#114B36]"
                  />
                  <span>Bersihkan file foto lama yang tidak lagi dipakai menu atau QRIS</span>
                </label>
              </div>

              {cleanupPreview && (
                <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 space-y-2 text-xs">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <span className="text-neutral-500 block">Transaksi Dihapus</span>
                      <span className="font-mono-tabular font-semibold text-neutral-900 mt-0.5 block">
                        {cleanupPreview.matchingOrders} pesanan
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Log Mutasi Stok</span>
                      <span className="font-mono-tabular font-semibold text-neutral-900 mt-0.5 block">
                        {cleanupPreview.matchingMovements} catatan
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Foto Tak Terpakai</span>
                      <span className="font-mono-tabular font-semibold text-neutral-900 mt-0.5 block">
                        {cleanupPreview.unusedUploadCount} file
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-neutral-500 pt-1 border-t border-neutral-200">
                    {cleanupPreview.activeProtectedOrders > 0
                      ? `${cleanupPreview.activeProtectedOrders} pesanan yang masih berjalan dilindungi dan tidak akan dihapus.`
                      : 'Seluruh daftar menu, pengaturan toko, dan QRIS tetap aman tersimpan.'}
                  </p>
                </div>
              )}

              {cleanupError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {cleanupError}
                </div>
              )}

              {cleanupNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {cleanupNotice}
                </div>
              )}

              {cleanupConfirmOpen && cleanupPreview ? (
                <div className="p-4 rounded-lg bg-red-50 border border-red-200 space-y-3">
                  <p className="text-xs text-red-900 leading-relaxed">
                    Anda akan menghapus permanen{' '}
                    <strong>{cleanupPreview.matchingOrders} pesanan</strong>,{' '}
                    <strong>{cleanupPreview.matchingMovements} log stok</strong>, dan{' '}
                    <strong>{cleanupPreview.unusedUploadCount} foto tak terpakai</strong>. Sebaiknya unduh backup terlebih dahulu sebelum melanjutkan.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={cleanupBusy}
                      onClick={handleConfirmCleanup}
                      className="px-3.5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50"
                    >
                      {cleanupBusy ? 'Menghapus Data...' : 'Ya, Hapus Permanen'}
                    </button>
                    <button
                      type="button"
                      disabled={backupBusy || cleanupBusy}
                      onClick={handleDownloadBackupFile}
                      className="px-3.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                    >
                      Unduh Backup Dulu
                    </button>
                    <button
                      type="button"
                      disabled={cleanupBusy}
                      onClick={() => setCleanupConfirmOpen(false)}
                      className="px-3.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    cleanupBusy ||
                    !cleanupPreview ||
                    (cleanupPreview.matchingOrders === 0 &&
                      cleanupPreview.matchingMovements === 0 &&
                      cleanupPreview.unusedUploadCount === 0)
                  }
                  onClick={() => {
                    setCleanupError(null);
                    setCleanupNotice(null);
                    setCleanupConfirmOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-lg border border-red-300 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 disabled:hover:bg-white inline-flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Data Periode Ini</span>
                </button>
              )}
            </section>
          )}
        </main>
      </div>

      <MenuFormModal
        isOpen={menuModalOpen}
        onClose={() => setMenuModalOpen(false)}
        editingItem={editingMenu}
        onUploadImage={onUploadImage}
        onSaveMenu={handleSaveMenu}
      />
    </div>
  );
}
