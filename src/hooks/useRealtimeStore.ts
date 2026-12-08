import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AdminAuthStatus,
  CleanupExecutionResult,
  CleanupOptions,
  CleanupPreviewResult,
  MenuItem,
  Order,
  OrderStatus,
  OrderType,
  PaymentMethod,
  StockMovement,
  StoreSettings,
  StoreSnapshot,
  WsServerEvent,
} from '../types';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Kala Rasa',
  subtitle: 'Dapur & Ruang Seduh Harian',
  isOpen: true,
  serviceFeePercent: 5,
  qrisMerchantName: 'KALA RASA CULINARY STUDIO',
};

export function useRealtimeStore() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [connectedClients, setConnectedClients] = useState<number>(1);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Admin Bearer token held strictly in JS/React memory (never persisted to storage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState<boolean>(false);
  const adminTokenRef = useRef<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef<number>(0);

  useEffect(() => {
    adminTokenRef.current = adminToken;
  }, [adminToken]);

  const applySnapshot = useCallback((snapshot: StoreSnapshot) => {
    setMenuItems(snapshot.menuItems);
    setOrders((prev) =>
      adminTokenRef.current || snapshot.orders.length > 0 ? snapshot.orders : prev
    );
    setStockMovements(snapshot.stockMovements);
    setStoreSettings(snapshot.storeSettings);
    setConnectedClients(snapshot.connectedClients);
    setIsLoading(false);
    setError(null);
  }, []);

  const handleWsEvent = useCallback(
    (event: WsServerEvent) => {
      switch (event.type) {
        case 'sync:init':
          applySnapshot(event.payload);
          break;
        case 'menu:created':
          setMenuItems((prev) => {
            if (prev.some((m) => m.id === event.payload.id)) return prev;
            return [event.payload, ...prev];
          });
          break;
        case 'menu:updated':
          setMenuItems((prev) =>
            prev.map((m) => (m.id === event.payload.id ? event.payload : m))
          );
          break;
        case 'menu:deleted':
          setMenuItems((prev) => prev.filter((m) => m.id !== event.payload.id));
          break;
        case 'stock:updated':
          setMenuItems((prev) =>
            prev.map((m) => (m.id === event.payload.menuItem.id ? event.payload.menuItem : m))
          );
          if (adminTokenRef.current) {
            setStockMovements((prev) => {
              if (prev.some((s) => s.id === event.payload.movement.id)) return prev;
              return [event.payload.movement, ...prev].slice(0, 60);
            });
          }
          break;
        case 'order:created':
          setOrders((prev) => {
            if (prev.some((o) => o.id === event.payload.id)) return prev;
            return [event.payload, ...prev];
          });
          break;
        case 'order:updated':
          setOrders((prev) =>
            prev.map((o) => {
              if (o.id !== event.payload.id) return o;
              // Preserve customer's own full details if public sanitized update arrives
              if (!adminTokenRef.current && event.payload.customerPhone === '') {
                return {
                  ...o,
                  paymentMethod: event.payload.paymentMethod,
                  orderStatus: event.payload.orderStatus,
                  paymentStatus: event.payload.paymentStatus,
                  paidAt: event.payload.paidAt,
                  updatedAt: event.payload.updatedAt,
                };
              }
              return event.payload;
            })
          );
          break;
        case 'settings:updated':
          setStoreSettings(event.payload);
          break;
        case 'presence:update':
          setConnectedClients(event.payload.connectedClients);
          break;
      }
    },
    [applySnapshot]
  );

  const fetchInitialState = useCallback(async () => {
    try {
      const token = adminTokenRef.current;
      const endpoint = token ? '/api/admin/state' : '/api/state';
      const res = await fetch(endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.status === 401 && token) {
        setAdminToken(null);
        return;
      }
      if (!res.ok) throw new Error('Gagal memuat data toko dari server.');
      const data = (await res.json()) as StoreSnapshot;
      applySnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
      setIsLoading(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    let active = true;
    fetchInitialState();

    const connectWs = () => {
      if (!active) return;
      setConnectionState('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        retryAttemptRef.current = 0;
        setConnectionState('connected');
        setError(null);
        if (adminTokenRef.current) {
          ws.send(JSON.stringify({ type: 'admin:auth', token: adminTokenRef.current }));
        }
      };

      ws.onmessage = (msg) => {
        if (!active) return;
        try {
          const parsed = JSON.parse(msg.data) as WsServerEvent;
          handleWsEvent(parsed);
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnectionState('disconnected');
        const delay = Math.min(8000, 1000 * Math.pow(1.5, retryAttemptRef.current));
        retryAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connectWs, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      active = false;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [fetchInitialState, handleWsEvent]);

  // --- Admin Authentication ---

  const checkAdminStatus = useCallback(async (): Promise<AdminAuthStatus> => {
    const token = adminTokenRef.current;
    const res = await fetch('/api/admin/status', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    const data = (await res.json()) as AdminAuthStatus;
    setNeedsAdminSetup(Boolean(data.needsSetup));
    if (token && !data.authenticated) {
      setAdminToken(null);
    }
    return data;
  }, []);

  const activateAdminSession = useCallback(
    async (token: string) => {
      adminTokenRef.current = token;
      setAdminToken(token);
      setNeedsAdminSetup(false);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'admin:auth', token }));
      }
      const res = await fetch('/api/admin/state', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const snapshot = (await res.json()) as StoreSnapshot;
        applySnapshot(snapshot);
      }
    },
    [applySnapshot]
  );

  const claimAdminPasscode = useCallback(
    async (passcode: string) => {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengatur kata sandi admin.');
      await activateAdminSession(data.token as string);
    },
    [activateAdminSession]
  );

  const loginAdmin = useCallback(
    async (passcode: string) => {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Kata sandi admin tidak sesuai.');
      await activateAdminSession(data.token as string);
    },
    [activateAdminSession]
  );

  const logoutAdmin = useCallback(async () => {
    const token = adminTokenRef.current;
    if (token) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    adminTokenRef.current = null;
    setAdminToken(null);
    setOrders([]);
    setStockMovements([]);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'admin:logout' }));
    }
  }, []);

  // Helper for authenticated admin fetch
  const adminFetch = useCallback(async (url: string, init: RequestInit = {}) => {
    const token = adminTokenRef.current;
    const headers = new Headers(init.headers);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const res = await fetch(url, { ...init, headers });
    if (res.status === 401) {
      adminTokenRef.current = null;
      setAdminToken(null);
      throw new Error('Sesi admin berakhir. Silakan masuk kembali.');
    }
    return res;
  }, []);

  // --- Customer Order Tracking ---

  const trackCustomerOrders = useCallback(
    async (refs: Array<{ id: string; paymentReference: string }>) => {
      if (refs.length === 0) return;
      try {
        const res = await fetch('/api/orders/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refs }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { orders: Order[] };
        if (Array.isArray(data.orders)) {
          setOrders((prev) => {
            const merged = [...data.orders];
            for (const existing of prev) {
              if (!merged.some((m) => m.id === existing.id)) {
                merged.push(existing);
              }
            }
            return merged;
          });
        }
      } catch {
        // Ignore tracking refresh errors
      }
    },
    []
  );

  // --- API Mutations ---

  const uploadImage = useCallback(
    async (dataUrl: string, filename: string): Promise<string> => {
      const res = await adminFetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, filename }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah foto.');
      return data.imageUrl as string;
    },
    [adminFetch]
  );

  const createMenu = useCallback(
    async (payload: Partial<MenuItem>): Promise<MenuItem> => {
      const res = await adminFetch('/api/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambahkan menu.');
      setMenuItems((prev) => (prev.some((m) => m.id === data.id) ? prev : [data, ...prev]));
      return data as MenuItem;
    },
    [adminFetch]
  );

  const updateMenu = useCallback(
    async (id: string, payload: Partial<MenuItem>): Promise<MenuItem> => {
      const res = await adminFetch(`/api/menu/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui menu.');
      setMenuItems((prev) => prev.map((m) => (m.id === data.id ? data : m)));
      return data as MenuItem;
    },
    [adminFetch]
  );

  const adjustStock = useCallback(
    async (id: string, opts: { delta?: number; absoluteStock?: number; reason?: string }) => {
      const res = await adminFetch(`/api/menu/${id}/stock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengubah stok.');
      setMenuItems((prev) =>
        prev.map((m) => (m.id === data.menuItem.id ? data.menuItem : m))
      );
      return data as { menuItem: MenuItem; movement: StockMovement };
    },
    [adminFetch]
  );

  const deleteMenu = useCallback(
    async (id: string) => {
      const res = await adminFetch(`/api/menu/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus menu.');
      setMenuItems((prev) => prev.filter((m) => m.id !== id));
    },
    [adminFetch]
  );

  const createOrder = useCallback(
    async (payload: {
      customerName: string;
      customerPhone: string;
      orderType: OrderType;
      tableOrAddress: string;
      notes: string;
      paymentMethod: PaymentMethod;
      items: Array<{ menuId: string; qty: number }>;
    }): Promise<Order> => {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat pesanan.');
      setOrders((prev) => (prev.some((o) => o.id === data.id) ? prev : [data, ...prev]));
      return data as Order;
    },
    []
  );

  const changeOrderPaymentMethod = useCallback(
    async (
      orderId: string,
      paymentReference: string,
      paymentMethod: PaymentMethod
    ): Promise<Order> => {
      const res = await fetch(`/api/orders/${orderId}/payment-method`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMethod, paymentReference }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengubah metode pembayaran.');
      setOrders((prev) => prev.map((o) => (o.id === data.id ? data : o)));
      return data as Order;
    },
    []
  );

  const payOrder = useCallback(
    async (orderId: string, paymentMethod?: PaymentMethod): Promise<Order> => {
      const res = await adminFetch(`/api/orders/${orderId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMethod }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengonfirmasi pembayaran.');
      setOrders((prev) => prev.map((o) => (o.id === data.id ? data : o)));
      return data as Order;
    },
    [adminFetch]
  );

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      payload: { orderStatus?: OrderStatus; paymentStatus?: Order['paymentStatus'] }
    ): Promise<Order> => {
      const res = await adminFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui status pesanan.');
      setOrders((prev) => prev.map((o) => (o.id === data.id ? data : o)));
      return data as Order;
    },
    [adminFetch]
  );

  const updateSettings = useCallback(
    async (payload: Partial<StoreSettings>): Promise<StoreSettings> => {
      const res = await adminFetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui pengaturan toko.');
      setStoreSettings(data);
      return data as StoreSettings;
    },
    [adminFetch]
  );

  const getStorageInfo = useCallback(async () => {
    const res = await adminFetch('/api/admin/storage');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal membaca info penyimpanan.');
    return data as {
      menuCount: number;
      orderCount: number;
      uploadCount: number;
      totalUploadBytes: number;
    };
  }, [adminFetch]);

  const downloadBackup = useCallback(async () => {
    const res = await adminFetch('/api/admin/backup');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mengunduh backup server.');
    return data as Record<string, unknown>;
  }, [adminFetch]);

  const restoreBackup = useCallback(
    async (backupPayload: unknown) => {
      const res = await adminFetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backupPayload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memulihkan backup.');
      await fetchInitialState();
      return data as {
        ok: boolean;
        restoredMenus: number;
        restoredOrders: number;
        restoredUploads: number;
      };
    },
    [adminFetch, fetchInitialState]
  );

  const previewCleanup = useCallback(
    async (opts: CleanupOptions): Promise<CleanupPreviewResult> => {
      const res = await adminFetch('/api/admin/cleanup/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghitung data periode.');
      return data as CleanupPreviewResult;
    },
    [adminFetch]
  );

  const runCleanup = useCallback(
    async (opts: CleanupOptions): Promise<CleanupExecutionResult> => {
      const res = await adminFetch('/api/admin/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membersihkan data periodik.');
      await fetchInitialState();
      return data as CleanupExecutionResult;
    },
    [adminFetch, fetchInitialState]
  );

  return {
    menuItems,
    orders,
    stockMovements,
    storeSettings,
    connectedClients,
    connectionState,
    isLoading,
    error,
    isAdminAuthenticated: Boolean(adminToken),
    needsAdminSetup,
    checkAdminStatus,
    claimAdminPasscode,
    loginAdmin,
    logoutAdmin,
    trackCustomerOrders,
    refreshState: fetchInitialState,
    uploadImage,
    createMenu,
    updateMenu,
    adjustStock,
    deleteMenu,
    createOrder,
    changeOrderPaymentMethod,
    payOrder,
    updateOrderStatus,
    updateSettings,
    getStorageInfo,
    downloadBackup,
    restoreBackup,
    previewCleanup,
    runCleanup,
  };
}
