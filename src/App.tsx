import { useEffect, useState } from 'react';
import { useRealtimeStore } from './hooks/useRealtimeStore';
import { StorefrontView } from './components/StorefrontView';
import { CartCheckoutDrawer, type CartEntry } from './components/CartCheckoutDrawer';
import { OrderPaymentModal } from './components/OrderPaymentModal';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminAuthGate } from './components/AdminAuthGate';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ErrorBoundary } from './components/ErrorBoundary';
import { playChime } from './utils/format';

function isAdminPath(): boolean {
  const cleanPath = window.location.pathname.replace(/\/+$/, '');
  return cleanPath === '/admin' || cleanPath.endsWith('/admin');
}

function AppShell() {
  const {
    menuItems,
    orders,
    stockMovements,
    storeSettings,
    connectedClients,
    connectionState,
    isLoading,
    error,
    authReady,
    currentUser,
    isAdminAuthenticated,
    isStoreClaimed,
    adminList,
    signInWithGoogle,
    logoutUser,
    claimStoreAdmin,
    addAdminEmail,
    removeAdminEmail,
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

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(isAdminPath());
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  // Clamp cart quantities whenever Firestore stock drops in real-time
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
            onLogout={logoutUser}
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
            adminList={adminList}
            currentUserEmail={currentUser?.email}
            onAddAdminEmail={addAdminEmail}
            onRemoveAdminEmail={removeAdminEmail}
          />
        ) : (
          <AdminAuthGate
            storeName={storeSettings.storeName}
            authReady={authReady}
            isStoreClaimed={isStoreClaimed}
            currentUser={currentUser}
            onSignInGoogle={signInWithGoogle}
            onClaimAdmin={claimStoreAdmin}
            onLogout={logoutUser}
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
          myOrdersCount={orders.length}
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
            currentUser={currentUser}
            onSignInBuyer={signInWithGoogle}
            onSubmitOrder={handleSubmitOrder}
          />

          <OrderPaymentModal
            isOpen={orderModalOpen}
            onClose={() => setOrderModalOpen(false)}
            orders={orders}
            activeOrderId={activeOrderId}
            onSelectOrder={setActiveOrderId}
            storeSettings={storeSettings}
            currentUser={currentUser}
            onSignInBuyer={signInWithGoogle}
            onChangePaymentMethod={changeOrderPaymentMethod}
          />
        </>
      )}
      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
