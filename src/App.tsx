import { useEffect, useMemo, useState } from 'react';
import { useRealtimeStore } from './hooks/useRealtimeStore';
import { StorefrontView } from './components/StorefrontView';
import { CartCheckoutDrawer, type CartEntry } from './components/CartCheckoutDrawer';
import { OrderPaymentModal } from './components/OrderPaymentModal';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminAuthGate } from './components/AdminAuthGate';
import { OfflineIndicator } from './components/OfflineIndicator';
import { playChime } from './utils/format';

const MY_ORDERS_KEY = 'kalarasa_my_order_refs';

interface TrackedOrderRef {
  id: string;
  paymentReference: string;
}

function isAdminPath(): boolean {
  const cleanPath = window.location.pathname.replace(/\/+$/, '');
  return cleanPath === '/admin' || cleanPath.endsWith('/admin');
}

export default function App() {
  const {
    menuItems,
    orders,
    stockMovements,
    storeSettings,
    connectedClients,
    connectionState,
    isLoading,
    error,
    isAdminAuthenticated,
    needsAdminSetup,
    checkAdminStatus,
    claimAdminPasscode,
    loginAdmin,
    logoutAdmin,
    trackCustomerOrders,
    refreshState,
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
  } = useRealtimeStore();

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminPath());
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [myOrderRefs, setMyOrderRefs] = useState<TrackedOrderRef[]>(() => {
    try {
      const saved = localStorage.getItem(MY_ORDERS_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? (parsed as TrackedOrderRef[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(isAdminPath());
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  // Load customer's own tracked orders on mount if any exist in localStorage
  useEffect(() => {
    if (!isAdminRoute && myOrderRefs.length > 0) {
      trackCustomerOrders(myOrderRefs);
    }
  }, [isAdminRoute, myOrderRefs, trackCustomerOrders]);

  // Clamp cart quantities whenever server stock drops in real-time
  useEffect(() => {
    setCart((prev) =>
      prev
        .map((entry) => {
          const menu = menuItems.find((m) => m.id === entry.menuId);
          if (!menu || !menu.isAvailable || menu.stock <= 0) return null;
          return {
            menuId: entry.menuId,
            qty: Math.min(entry.qty, menu.stock),
          };
        })
        .filter((x): x is CartEntry => x !== null)
    );
  }, [menuItems]);

  const myOrders = useMemo(() => {
    const trackedIds = new Set(myOrderRefs.map((r) => r.id));
    return orders.filter((o) => trackedIds.has(o.id));
  }, [orders, myOrderRefs]);

  const handleAddToCart = (menuId: string, qty = 1) => {
    const menu = menuItems.find((m) => m.id === menuId);
    if (!menu || !menu.isAvailable || menu.stock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((c) => c.menuId === menuId);
      if (existing) {
        const nextQty = Math.min(menu.stock, existing.qty + qty);
        return prev.map((c) => (c.menuId === menuId ? { ...c, qty: nextQty } : c));
      }
      return [...prev, { menuId, qty: Math.min(menu.stock, qty) }];
    });
  };

  const handleUpdateQty = (menuId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.menuId !== menuId));
      return;
    }
    const menu = menuItems.find((m) => m.id === menuId);
    const maxStock = menu ? menu.stock : qty;
    setCart((prev) =>
      prev.map((c) => (c.menuId === menuId ? { ...c, qty: Math.min(qty, maxStock) } : c))
    );
  };

  const handleRemoveCartItem = (menuId: string) => {
    setCart((prev) => prev.filter((c) => c.menuId !== menuId));
  };

  const handleSubmitOrder = async (
    payload: Parameters<typeof createOrder>[0] extends infer P ? Omit<P, 'items'> : never
  ) => {
    const newOrder = await createOrder({
      ...payload,
      items: cart.map((c) => ({ menuId: c.menuId, qty: c.qty })),
    });

    playChime('order');
    setCart([]);
    setCartOpen(false);

    const updatedRefs: TrackedOrderRef[] = [
      { id: newOrder.id, paymentReference: newOrder.paymentReference },
      ...myOrderRefs.filter((r) => r.id !== newOrder.id),
    ].slice(0, 12);
    setMyOrderRefs(updatedRefs);
    try {
      localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(updatedRefs));
    } catch {
      // Ignore storage limits
    }

    setActiveOrderId(newOrder.id);
    setOrderModalOpen(true);
  };

  const exitAdminToStorefront = () => {
    window.history.pushState({}, '', '/');
    setIsAdminRoute(false);
  };

  return (
    <>
      {error && (
        <div className="bg-red-700 text-white text-xs px-4 py-2 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={refreshState}
            className="underline font-semibold ml-4"
          >
            Muat Ulang
          </button>
        </div>
      )}

      {isAdminRoute ? (
        isAdminAuthenticated ? (
          <AdminDashboard
            menuItems={menuItems}
            orders={orders}
            stockMovements={stockMovements}
            storeSettings={storeSettings}
            connectionState={connectionState}
            connectedClients={connectedClients}
            onExitAdmin={exitAdminToStorefront}
            onLogout={logoutAdmin}
            onUploadImage={uploadImage}
            onCreateMenu={createMenu}
            onUpdateMenu={updateMenu}
            onAdjustStock={adjustStock}
            onDeleteMenu={deleteMenu}
            onPayOrder={(id) => payOrder(id)}
            onUpdateOrderStatus={updateOrderStatus}
            onUpdateSettings={updateSettings}
            onGetStorageInfo={getStorageInfo}
            onDownloadBackup={downloadBackup}
            onRestoreBackup={restoreBackup}
            onPreviewCleanup={previewCleanup}
            onRunCleanup={runCleanup}
          />
        ) : (
          <AdminAuthGate
            storeName={storeSettings.storeName}
            needsSetup={needsAdminSetup}
            onCheckStatus={checkAdminStatus}
            onClaimPasscode={claimAdminPasscode}
            onLogin={loginAdmin}
            onBackToStore={exitAdminToStorefront}
          />
        )
      ) : (
        <StorefrontView
          menuItems={menuItems}
          storeSettings={storeSettings}
          cart={cart}
          onAddToCart={handleAddToCart}
          onUpdateQty={handleUpdateQty}
          onOpenCart={() => setCartOpen(true)}
          onOpenOrders={() => setOrderModalOpen(true)}
          myOrdersCount={myOrders.length}
          isLoading={isLoading}
        />
      )}

      {!isAdminRoute && (
        <>
          <CartCheckoutDrawer
            isOpen={cartOpen}
            onClose={() => setCartOpen(false)}
            cart={cart}
            menuItems={menuItems}
            storeSettings={storeSettings}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveCartItem}
            onSubmitOrder={handleSubmitOrder}
          />

          <OrderPaymentModal
            isOpen={orderModalOpen}
            onClose={() => setOrderModalOpen(false)}
            orders={myOrders}
            activeOrderId={activeOrderId}
            onSelectOrder={setActiveOrderId}
            storeSettings={storeSettings}
            onChangePaymentMethod={changeOrderPaymentMethod}
          />
        </>
      )}
      <OfflineIndicator />
    </>
  );
}
