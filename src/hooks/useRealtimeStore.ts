import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { primeMediaCache } from '../utils/mediaResolver';
import type {
  AdminAccessEntry,
  CleanupExecutionResult,
  CleanupOptions,
  CleanupPreviewResult,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  StockMovement,
  StoreSettings,
} from '../types';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'QRIS',
  'Virtual Account',
  'E-Wallet',
  'Tunai / Kasir',
];

function normalizeEnabledMethods(val: unknown): PaymentMethod[] {
  if (!Array.isArray(val)) return ALL_PAYMENT_METHODS;
  const valid = val.filter((item): item is PaymentMethod =>
    typeof item === 'string' && ALL_PAYMENT_METHODS.includes(item as PaymentMethod)
  );
  return valid.length > 0 ? Array.from(new Set(valid)) : ['Tunai / Kasir'];
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Kala Rasa',
  subtitle: 'Dapur & Ruang Seduh Harian — Pesan Langsung dari Meja atau Rumah',
  isOpen: true,
  serviceFeePercent: 5,
  qrisMerchantName: 'KALA RASA CULINARY STUDIO',
  qrisImageUrl: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
  ewalletProvider: '',
  ewalletNumber: '',
  ewalletAccountName: '',
  enabledPaymentMethods: ALL_PAYMENT_METHODS,
};

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapDocToMenuItem(data: Record<string, unknown>, id: string): MenuItem {
  return {
    id: String(data.id || id),
    name: String(data.name || ''),
    category: (data.category as MenuCategory) || 'Makanan Utama',
    description: String(data.description || ''),
    price: Number(data.price || 0),
    stock: Number(data.stock || 0),
    unit: String(data.unit || 'porsi'),
    imageUrl: String(data.imageUrl || ''),
    isAvailable: Boolean(data.isAvailable ?? true),
    featured: Boolean(data.featured ?? false),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapDocToOrder(data: Record<string, unknown>, id: string): Order {
  return {
    id: String(data.id || id),
    orderNumber: String(data.orderNumber || ''),
    buyerUid: typeof data.buyerUid === 'string' ? data.buyerUid : undefined,
    customerName: String(data.customerName || ''),
    customerPhone: String(data.customerPhone || ''),
    orderType: (data.orderType as OrderType) || 'Makan di Tempat',
    tableOrAddress: String(data.tableOrAddress || ''),
    notes: String(data.notes || ''),
    items: Array.isArray(data.items) ? (data.items as OrderItem[]) : [],
    subtotal: Number(data.subtotal || 0),
    serviceFee: Number(data.serviceFee || 0),
    total: Number(data.total || 0),
    paymentMethod: (data.paymentMethod as PaymentMethod) || 'QRIS',
    paymentStatus: (data.paymentStatus as Order['paymentStatus']) || 'Menunggu Pembayaran',
    paymentReference: String(data.paymentReference || ''),
    virtualAccountNumber:
      typeof data.virtualAccountNumber === 'string' ? data.virtualAccountNumber : undefined,
    qrisPayload: typeof data.qrisPayload === 'string' ? data.qrisPayload : undefined,
    paidAt: data.paidAt ? toIsoString(data.paidAt) : undefined,
    orderStatus: (data.orderStatus as OrderStatus) || 'Pesanan Baru',
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapDocToMovement(data: Record<string, unknown>, id: string): StockMovement {
  return {
    id: String(data.id || id),
    menuId: String(data.menuId || ''),
    menuName: String(data.menuName || ''),
    delta: Number(data.delta || 0),
    previousStock: Number(data.previousStock || 0),
    newStock: Number(data.newStock || 0),
    reason: String(data.reason || ''),
    actorUid: typeof data.actorUid === 'string' ? data.actorUid : undefined,
    orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
    timestamp: toIsoString(data.timestamp),
  };
}

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `Domain "${host}" belum diizinkan di Firebase Authentication. Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Proses masuk Google dibatalkan.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'Popup login diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.';
  }
  return msg || 'Gagal masuk dengan akun Google.';
}

function makeSafeId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  return `${prefix}-${rand}`;
}

export function useRealtimeStore() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false);
  const [isStoreClaimed, setIsStoreClaimed] = useState<boolean | null>(null);
  const [adminList, setAdminList] = useState<AdminAccessEntry[]>([]);
  const seededOnceRef = useRef<boolean>(false);

  // 1a. Live subscription to non-PII store admin claim status
  useEffect(() => {
    const statusRef = doc(db, 'settings', 'adminStatus');
    const unsubscribe = onSnapshot(
      statusRef,
      (snap) => {
        setIsStoreClaimed(snap.exists() && Boolean((snap.data() as { claimed?: boolean }).claimed));
      },
      () => {
        setIsStoreClaimed(false);
      }
    );
    return unsubscribe;
  }, []);

  const checkAdminRoleForUser = useCallback(async (user: User | null): Promise<boolean> => {
    if (!user || !user.emailVerified || !user.email) {
      return false;
    }
    const emailLower = user.email.trim().toLowerCase();
    try {
      const [accessSnap, legacySnap] = await Promise.all([
        getDoc(doc(db, 'adminAccess', emailLower)).catch(() => null),
        getDoc(doc(db, 'admins', user.uid)).catch(() => null),
      ]);
      if (accessSnap?.exists() || legacySnap?.exists()) {
        return true;
      }
      // Fallback check if user is the primary admin owner
      const ownerSnap = await getDoc(doc(db, 'settings', 'adminOwner')).catch(() => null);
      return Boolean(ownerSnap?.exists());
    } catch {
      return false;
    }
  }, []);

  // 1b. Auth readiness gate & admin role verification
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user || !user.emailVerified) {
        setIsAdminAuthenticated(false);
        setAuthReady(true);
        return;
      }
      const allowed = await checkAdminRoleForUser(user);
      setIsAdminAuthenticated(allowed);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [checkAdminRoleForUser]);

  // 2. Public live subscription to Store Settings
  useEffect(() => {
    const settingsRef = doc(db, 'settings', 'store');
    const unsubscribe = onSnapshot(
      settingsRef,
      (snap) => {
        setConnectionState('connected');
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          setStoreSettings({
            storeName: String(data.storeName || DEFAULT_SETTINGS.storeName),
            subtitle: String(data.subtitle || DEFAULT_SETTINGS.subtitle),
            isOpen: data.isOpen !== undefined ? Boolean(data.isOpen) : true,
            serviceFeePercent: Number(data.serviceFeePercent ?? 5),
            qrisMerchantName: String(data.qrisMerchantName || DEFAULT_SETTINGS.qrisMerchantName),
            qrisImageUrl: typeof data.qrisImageUrl === 'string' ? data.qrisImageUrl : '',
            bankName: typeof data.bankName === 'string' ? data.bankName : '',
            bankAccountNumber: typeof data.bankAccountNumber === 'string' ? data.bankAccountNumber : '',
            bankAccountHolder: typeof data.bankAccountHolder === 'string' ? data.bankAccountHolder : '',
            ewalletProvider: typeof data.ewalletProvider === 'string' ? data.ewalletProvider : '',
            ewalletNumber: typeof data.ewalletNumber === 'string' ? data.ewalletNumber : '',
            ewalletAccountName: typeof data.ewalletAccountName === 'string' ? data.ewalletAccountName : '',
            enabledPaymentMethods: normalizeEnabledMethods(data.enabledPaymentMethods),
          });
        }
      },
      (err) => {
        setConnectionState('disconnected');
        handleFirestoreError(err, OperationType.GET, 'settings/store');
      }
    );
    return unsubscribe;
  }, []);

  // 3. Public live subscription to Menu Catalog & Stock
  useEffect(() => {
    const q = query(collection(db, 'menuItems'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => mapDocToMenuItem(d.data(), d.id));
        items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        setMenuItems(items);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        setIsLoading(false);
        setError('Gagal memuat katalog menu dari Firestore.');
        handleFirestoreError(err, OperationType.LIST, 'menuItems');
      }
    );
    return unsubscribe;
  }, []);

  // 4. First-time initial store seeding (guarded by sentinel doc settings/store, admin-only, runs once)
  useEffect(() => {
    if (!authReady || !isAdminAuthenticated || !currentUser || seededOnceRef.current) return;
    seededOnceRef.current = true;

    (async () => {
      try {
        const settingsSnap = await getDoc(doc(db, 'settings', 'store'));
        if (settingsSnap.exists()) return;

        const batch = writeBatch(db);
        batch.set(doc(db, 'settings', 'store'), {
          ...DEFAULT_SETTINGS,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'counters', 'orders'), {
          value: 1043,
          updatedAt: serverTimestamp(),
        });

        const starterMenus: Array<Omit<MenuItem, 'updatedAt'>> = [
          {
            id: 'menu-wagyu-donburi',
            name: 'Wagyu Teriyaki Donburi',
            category: 'Makanan Utama',
            description:
              'Irisan daging wagyu panggang dengan saus tare karamel, telur ajitama setengah matang, daun bawang bakar, dan wijen sangrai di atas nasi pulen.',
            price: 92000,
            stock: 18,
            unit: 'porsi',
            imageUrl: '/src/assets/images/menu_wagyu_donburi_1796702537535.jpg',
            isAvailable: true,
            featured: true,
          },
          {
            id: 'menu-truffle-pasta',
            name: 'Wild Mushroom Truffle Tagliatelle',
            category: 'Makanan Utama',
            description:
              'Pasta tagliatelle buatan tangan dengan jamur hutan panggang, mentega truffle hitam, keju parmesan tua, dan daun thyme segar.',
            price: 84000,
            stock: 14,
            unit: 'porsi',
            imageUrl: '/src/assets/images/menu_truffle_pasta_1796702539360.jpg',
            isAvailable: true,
            featured: true,
          },
          {
            id: 'menu-matcha-oat',
            name: 'Ceremonial Matcha Oat Latte',
            category: 'Kopi & Minuman',
            description:
              'Matcha ceremonial grade dari Uji diseduh dingin berlapis susu oat creamy tanpa pemanis berlebih.',
            price: 44000,
            stock: 26,
            unit: 'gelas',
            imageUrl: '/src/assets/images/menu_matcha_oat_latte_1796702538492.jpg',
            isAvailable: true,
            featured: true,
          },
          {
            id: 'menu-butter-croissant',
            name: 'French Butter Croissant',
            category: 'Pastry & Camilan',
            description:
              'Croissant berlapis 27 lipatan menggunakan mentega fermentasi Prancis, dipanggang setiap pagi hingga renyah keemasan.',
            price: 36000,
            stock: 9,
            unit: 'pcs',
            imageUrl: '/src/assets/images/menu_butter_croissant_1796702538288.jpg',
            isAvailable: true,
            featured: false,
          },
          {
            id: 'menu-cold-brew-500',
            name: 'Single Origin Cold Brew 500ml',
            category: 'Kemasan / Pantry',
            description:
              'Ekstraksi kopi Arabika Gayo seduh dingin selama 18 jam dalam botol kaca amber apothecary. Siap tuang untuk 4–5 sajian.',
            price: 78000,
            stock: 12,
            unit: 'botol',
            imageUrl: '/src/assets/images/menu_cold_brew_bottle_1796702538895.jpg',
            isAvailable: true,
            featured: true,
          },
          {
            id: 'menu-bistro-brunch',
            name: 'Avocado Grain Bowl & Brew Set',
            category: 'Makanan Utama',
            description:
              'Paket sarapan siang berisi roasted grain bowl dengan alpukat, telur rebus lembut, dan es kopi hitam house blend.',
            price: 98000,
            stock: 4,
            unit: 'paket',
            imageUrl: '/src/assets/images/hero_culinary_table_1796702537165.jpg',
            isAvailable: true,
            featured: false,
          },
        ];

        for (const item of starterMenus) {
          batch.set(doc(db, 'menuItems', item.id), {
            ...item,
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (err) {
        console.error('Starter seeding error:', err);
      }
    })();
  }, [authReady, isAdminAuthenticated, currentUser]);

  // 5. Role-scoped live Orders subscription (Admin sees all recent 200; Buyer sees own orders only)
  const currentUid = currentUser?.uid || null;
  const emailVerified = Boolean(currentUser?.emailVerified);

  useEffect(() => {
    if (!authReady || !currentUid || !emailVerified) {
      setOrders([]);
      return;
    }

    const q = isAdminAuthenticated
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200))
      : query(collection(db, 'orders'), where('buyerUid', '==', currentUid), limit(30));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapDocToOrder(d.data(), d.id));
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setOrders(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );
    return unsubscribe;
  }, [authReady, currentUid, emailVerified, isAdminAuthenticated]);

  // 6. Admin-only live Stock Movements subscription
  useEffect(() => {
    if (!authReady || !isAdminAuthenticated) {
      setStockMovements([]);
      return;
    }

    const q = query(collection(db, 'stockMovements'), orderBy('timestamp', 'desc'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setStockMovements(snapshot.docs.map((d) => mapDocToMovement(d.data(), d.id)));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'stockMovements');
      }
    );
    return unsubscribe;
  }, [authReady, isAdminAuthenticated]);

  // 6b. Admin-only live Admin Access list subscription
  useEffect(() => {
    if (!authReady || !isAdminAuthenticated) {
      setAdminList([]);
      return;
    }

    const q = query(collection(db, 'adminAccess'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const entries: AdminAccessEntry[] = snapshot.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            email: String(data.email || d.id),
            role: data.role === 'owner' ? 'owner' : 'admin',
            addedBy: String(data.addedBy || ''),
            createdAt: toIsoString(data.createdAt),
          };
        });
        entries.sort((a, b) => {
          if (a.role === 'owner' && b.role !== 'owner') return -1;
          if (a.role !== 'owner' && b.role === 'owner') return 1;
          return a.email.localeCompare(b.email);
        });
        setAdminList(entries);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'adminAccess');
      }
    );
    return unsubscribe;
  }, [authReady, isAdminAuthenticated]);

  // --- Authentication & Admin Management Actions ---

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const logoutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const claimStoreAdmin = useCallback(async () => {
    let user = auth.currentUser;
    if (!user) {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        user = result.user;
      } catch (err) {
        throw new Error(formatAuthError(err));
      }
    }
    if (!user || !user.emailVerified || !user.email) {
      throw new Error('Akun Google terverifikasi diperlukan untuk menjadi Admin Utama.');
    }

    const emailLower = user.email.trim().toLowerCase();
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'adminOwner'), {
        ownerUid: user.uid,
        ownerEmail: emailLower,
        claimedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'settings', 'adminStatus'), {
        claimed: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'adminAccess', emailLower), {
        email: emailLower,
        role: 'owner',
        addedBy: emailLower,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setIsStoreClaimed(true);
      setIsAdminAuthenticated(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        setIsStoreClaimed(true);
        throw new Error('Toko ini sudah memiliki Admin Utama. Masuk dengan email admin yang terdaftar.');
      }
      handleFirestoreError(err, OperationType.WRITE, 'settings/adminOwner');
    }
  }, []);

  const addAdminEmail = useCallback(
    async (rawEmail: string) => {
      const actor = auth.currentUser;
      if (!actor || !actor.email || !isAdminAuthenticated) {
        throw new Error('Sesi admin diperlukan.');
      }
      const emailLower = rawEmail.trim().toLowerCase();
      if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(emailLower)) {
        throw new Error('Format alamat email Google tidak valid.');
      }
      if (adminList.some((a) => a.email === emailLower)) {
        throw new Error(`Email ${emailLower} sudah terdaftar sebagai admin.`);
      }
      try {
        await setDoc(doc(db, 'adminAccess', emailLower), {
          email: emailLower,
          role: 'admin',
          addedBy: actor.email.trim().toLowerCase(),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `adminAccess/${emailLower}`);
      }
    },
    [adminList, isAdminAuthenticated]
  );

  const removeAdminEmail = useCallback(
    async (rawEmail: string) => {
      const actor = auth.currentUser;
      if (!actor || !actor.email || !isAdminAuthenticated) {
        throw new Error('Sesi admin diperlukan.');
      }
      const emailLower = rawEmail.trim().toLowerCase();
      if (emailLower === actor.email.trim().toLowerCase()) {
        throw new Error('Anda tidak dapat menghapus akun yang sedang digunakan.');
      }
      const target = adminList.find((a) => a.email === emailLower);
      if (target?.role === 'owner') {
        throw new Error('Admin Utama (Pemilik) tidak dapat dihapus.');
      }
      try {
        await deleteDoc(doc(db, 'adminAccess', emailLower));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `adminAccess/${emailLower}`);
      }
    },
    [adminList, isAdminAuthenticated]
  );

  // --- Admin Media Upload (Compressed into /media/{mediaId}) ---

  const uploadImage = useCallback(
    async (dataUrl: string, filename: string): Promise<string> => {
      const uid = auth.currentUser?.uid;
      if (!uid || !isAdminAuthenticated) {
        throw new Error('Masuk sebagai admin terlebih dahulu untuk mengunggah foto.');
      }
      if (dataUrl.length > 350000) {
        throw new Error('Ukuran gambar terlalu besar setelah kompresi. Gunakan gambar lebih kecil.');
      }
      const mediaId = makeSafeId('med');
      try {
        await setDoc(doc(db, 'media', mediaId), {
          id: mediaId,
          dataUrl,
          filename: (filename || 'image.jpg').slice(0, 120),
          uploadedBy: uid,
          createdAt: serverTimestamp(),
        });
        primeMediaCache(mediaId, dataUrl);
        return `/media/${mediaId}`;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `media/${mediaId}`);
      }
    },
    [isAdminAuthenticated]
  );

  // --- Menu CRUD & Stock Control (Admin) ---

  const createMenu = useCallback(
    async (payload: Partial<MenuItem>): Promise<MenuItem> => {
      const uid = auth.currentUser?.uid;
      if (!uid || !isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

      const name = (payload.name || '').trim();
      const price = Math.round(Number(payload.price || 0));
      const stock = Math.max(0, Math.floor(Number(payload.stock ?? 0)));
      if (!name || !Number.isFinite(price) || price <= 0) {
        throw new Error('Nama menu dan harga yang valid wajib diisi.');
      }

      const id = makeSafeId('menu');
      const movementId = makeSafeId('stk');
      const docData = {
        id,
        name: name.slice(0, 120),
        category: (payload.category || 'Makanan Utama') as MenuCategory,
        description: (payload.description || 'Menu pilihan dapur harian.').trim().slice(0, 600),
        price,
        stock,
        unit: (payload.unit || 'porsi').trim().slice(0, 32) || 'porsi',
        imageUrl: (payload.imageUrl || '').trim().slice(0, 500),
        isAvailable: payload.isAvailable !== undefined ? Boolean(payload.isAvailable) : true,
        featured: Boolean(payload.featured),
        updatedAt: serverTimestamp(),
      };

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'menuItems', id), docData);
        batch.set(doc(db, 'stockMovements', movementId), {
          id: movementId,
          menuId: id,
          menuName: docData.name,
          delta: stock,
          previousStock: 0,
          newStock: stock,
          reason: 'Menu Baru Ditambahkan',
          actorUid: uid,
          timestamp: serverTimestamp(),
        });
        await batch.commit();
        return { ...docData, updatedAt: new Date().toISOString() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `menuItems/${id}`);
      }
    },
    [isAdminAuthenticated]
  );

  const updateMenu = useCallback(
    async (id: string, payload: Partial<MenuItem>): Promise<MenuItem> => {
      const uid = auth.currentUser?.uid;
      if (!uid || !isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

      const existing = menuItems.find((m) => m.id === id);
      if (!existing) throw new Error('Menu tidak ditemukan.');

      const nextPrice =
        payload.price !== undefined && Number(payload.price) > 0
          ? Math.round(Number(payload.price))
          : existing.price;
      const nextStock =
        payload.stock !== undefined && Number.isFinite(Number(payload.stock))
          ? Math.max(0, Math.floor(Number(payload.stock)))
          : existing.stock;

      const updatedPayload = {
        id: existing.id,
        name: (payload.name !== undefined ? payload.name.trim() : existing.name).slice(0, 120),
        category: (payload.category || existing.category) as MenuCategory,
        description: (
          payload.description !== undefined ? payload.description.trim() : existing.description
        ).slice(0, 600),
        price: nextPrice,
        stock: nextStock,
        unit: (payload.unit !== undefined ? payload.unit.trim() : existing.unit).slice(0, 32) || 'porsi',
        imageUrl: (payload.imageUrl !== undefined ? payload.imageUrl.trim() : existing.imageUrl).slice(
          0,
          500
        ),
        isAvailable:
          typeof payload.isAvailable === 'boolean' ? payload.isAvailable : existing.isAvailable,
        featured: typeof payload.featured === 'boolean' ? payload.featured : existing.featured,
        updatedAt: serverTimestamp(),
      };

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'menuItems', id), updatedPayload);
        if (nextStock !== existing.stock) {
          const mvId = makeSafeId('stk');
          batch.set(doc(db, 'stockMovements', mvId), {
            id: mvId,
            menuId: existing.id,
            menuName: updatedPayload.name,
            delta: nextStock - existing.stock,
            previousStock: existing.stock,
            newStock: nextStock,
            reason: 'Penyesuaian Detail Menu',
            actorUid: uid,
            timestamp: serverTimestamp(),
          });
        }
        await batch.commit();
        return { ...updatedPayload, updatedAt: new Date().toISOString() };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `menuItems/${id}`);
      }
    },
    [isAdminAuthenticated, menuItems]
  );

  const adjustStock = useCallback(
    async (id: string, opts: { delta?: number; absoluteStock?: number; reason?: string }) => {
      const uid = auth.currentUser?.uid;
      if (!uid || !isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

      try {
        return await runTransaction(db, async (tx) => {
          const menuRef = doc(db, 'menuItems', id);
          const snap = await tx.get(menuRef);
          if (!snap.exists()) throw new Error('Menu tidak ditemukan.');
          const prev = mapDocToMenuItem(snap.data(), snap.id);

          let nextStock = prev.stock;
          if (opts.absoluteStock !== undefined && Number.isFinite(Number(opts.absoluteStock))) {
            nextStock = Math.max(0, Math.floor(Number(opts.absoluteStock)));
          } else if (opts.delta !== undefined && Number.isFinite(Number(opts.delta))) {
            nextStock = Math.max(0, prev.stock + Math.trunc(Number(opts.delta)));
          } else {
            throw new Error('Nilai perubahan stok tidak valid.');
          }

          const mvId = makeSafeId('stk');
          const reason =
            (opts.reason || '').trim().slice(0, 160) ||
            (nextStock >= prev.stock ? 'Restok Admin' : 'Koreksi Stok Admin');

          tx.update(menuRef, {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'stockMovements', mvId), {
            id: mvId,
            menuId: prev.id,
            menuName: prev.name,
            delta: nextStock - prev.stock,
            previousStock: prev.stock,
            newStock: nextStock,
            reason,
            actorUid: uid,
            timestamp: serverTimestamp(),
          });

          return {
            menuItem: { ...prev, stock: nextStock, updatedAt: new Date().toISOString() },
          };
        });
      } catch (err) {
        if (err instanceof Error && !err.message.includes('permission')) throw err;
        handleFirestoreError(err, OperationType.UPDATE, `menuItems/${id}`);
      }
    },
    [isAdminAuthenticated]
  );

  const deleteMenu = useCallback(
    async (id: string) => {
      if (!isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');
      try {
        await deleteDoc(doc(db, 'menuItems', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `menuItems/${id}`);
      }
    },
    [isAdminAuthenticated]
  );

  // --- Atomic Checkout (Buyer Transaction) ---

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
      const user = auth.currentUser;
      if (!user || !user.emailVerified) {
        throw new Error('Silakan masuk dengan akun Google terlebih dahulu sebelum memesan.');
      }
      if (!payload.items || payload.items.length === 0) {
        throw new Error('Keranjang belanja masih kosong.');
      }

      const orderId = makeSafeId('ord');
      try {
        return await runTransaction(db, async (tx) => {
          const settingsRef = doc(db, 'settings', 'store');
          const counterRef = doc(db, 'counters', 'orders');

          const [settingsSnap, counterSnap, ...menuSnaps] = await Promise.all([
            tx.get(settingsRef),
            tx.get(counterRef),
            ...payload.items.map((item) => tx.get(doc(db, 'menuItems', item.menuId))),
          ]);

          const settingsData = settingsSnap.exists()
            ? (settingsSnap.data() as Record<string, unknown>)
            : DEFAULT_SETTINGS;
          if (settingsData.isOpen === false) {
            throw new Error('Toko sedang tutup sementara. Silakan coba lagi nanti.');
          }

          const currentCounter = counterSnap.exists()
            ? Number((counterSnap.data() as { value?: number }).value || 1043)
            : 1043;
          const nextCounter = currentCounter + 1;
          const orderNumber = `KR-${nextCounter}`;

          const orderItems: OrderItem[] = [];
          let subtotal = 0;
          const stockUpdates: Array<{
            menuRef: ReturnType<typeof doc>;
            menu: MenuItem;
            qty: number;
            newStock: number;
          }> = [];

          for (let i = 0; i < payload.items.length; i++) {
            const reqItem = payload.items[i];
            const snap = menuSnaps[i];
            if (!snap.exists()) {
              throw new Error('Salah satu menu tidak lagi tersedia.');
            }
            const menu = mapDocToMenuItem(snap.data(), snap.id);
            const qty = Math.floor(Number(reqItem.qty));
            if (!Number.isFinite(qty) || qty <= 0) {
              throw new Error('Jumlah pesanan tidak valid.');
            }
            if (!menu.isAvailable) {
              throw new Error(`${menu.name} sedang dinonaktifkan oleh dapur.`);
            }
            if (menu.stock < qty) {
              throw new Error(`Stok ${menu.name} hanya tersisa ${menu.stock} ${menu.unit}.`);
            }
            const newStock = menu.stock - qty;
            subtotal += menu.price * qty;
            orderItems.push({
              menuId: menu.id,
              name: menu.name,
              price: menu.price,
              qty,
              imageUrl: menu.imageUrl.slice(0, 500),
            });
            stockUpdates.push({ menuRef: snap.ref, menu, qty, newStock });
          }

          const feePercent = Number(settingsData.serviceFeePercent ?? storeSettings.serviceFeePercent);
          const serviceFee = Math.round(subtotal * (feePercent / 100));
          const total = subtotal + serviceFee;
          const refSuffix = Math.floor(1000 + Math.random() * 9000);
          const paymentReference = `${payload.paymentMethod
            .slice(0, 4)
            .toUpperCase()
            .replace(/[^A-Z]/g, 'PAY')}-${orderNumber}-${refSuffix}`;

          const configuredBankNumber =
            typeof settingsData.bankAccountNumber === 'string'
              ? settingsData.bankAccountNumber.trim().slice(0, 40)
              : '';
          const vaNumber =
            payload.paymentMethod === 'Virtual Account' && configuredBankNumber
              ? configuredBankNumber
              : null;
          const qrisPayload: string | null = null;

          const tableOrAddress =
            payload.tableOrAddress.trim() ||
            (payload.orderType === 'Ambil Sendiri' ? 'Pick-up Counter' : 'Meja 01');

          const orderDoc: Record<string, unknown> = {
            id: orderId,
            orderNumber,
            buyerUid: user.uid,
            customerName: payload.customerName.trim().slice(0, 120),
            customerPhone: payload.customerPhone.trim().slice(0, 40),
            orderType: payload.orderType,
            tableOrAddress: tableOrAddress.slice(0, 240),
            notes: payload.notes.trim().slice(0, 300),
            items: orderItems,
            subtotal,
            serviceFee,
            total,
            paymentMethod: payload.paymentMethod,
            paymentStatus: 'Menunggu Pembayaran',
            paymentReference,
            orderStatus: 'Pesanan Baru',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (vaNumber) orderDoc.virtualAccountNumber = vaNumber;
          if (qrisPayload) orderDoc.qrisPayload = qrisPayload;

          // All writes happen strictly after all reads
          if (counterSnap.exists()) {
            tx.update(counterRef, { value: nextCounter, updatedAt: serverTimestamp() });
          } else {
            tx.set(counterRef, { value: nextCounter, updatedAt: serverTimestamp() });
          }

          tx.set(doc(db, 'orders', orderId), orderDoc);

          for (const upd of stockUpdates) {
            tx.update(upd.menuRef, {
              stock: upd.newStock,
              updatedAt: serverTimestamp(),
            });
            const mvId = makeSafeId('stk');
            tx.set(doc(db, 'stockMovements', mvId), {
              id: mvId,
              menuId: upd.menu.id,
              menuName: upd.menu.name,
              delta: -upd.qty,
              previousStock: upd.menu.stock,
              newStock: upd.newStock,
              reason: `Pesanan #${orderNumber}`,
              actorUid: user.uid,
              orderId,
              timestamp: serverTimestamp(),
            });
          }

          const nowIso = new Date().toISOString();
          return {
            id: orderId,
            orderNumber,
            buyerUid: user.uid,
            customerName: String(orderDoc.customerName),
            customerPhone: String(orderDoc.customerPhone),
            orderType: payload.orderType,
            tableOrAddress: String(orderDoc.tableOrAddress),
            notes: String(orderDoc.notes),
            items: orderItems,
            subtotal,
            serviceFee,
            total,
            paymentMethod: payload.paymentMethod,
            paymentStatus: 'Menunggu Pembayaran',
            paymentReference,
            virtualAccountNumber: vaNumber || undefined,
            qrisPayload: qrisPayload || undefined,
            orderStatus: 'Pesanan Baru',
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        });
      } catch (err) {
        if (err instanceof Error && !err.message.includes('permission')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }
    },
    [storeSettings.serviceFeePercent]
  );

  // --- Buyer Payment Method Switch ---

  const changeOrderPaymentMethod = useCallback(
    async (
      orderId: string,
      _paymentReference: string,
      paymentMethod: PaymentMethod
    ): Promise<Order> => {
      const existing = orders.find((o) => o.id === orderId);
      if (!existing) throw new Error('Pesanan tidak ditemukan.');
      if (
        existing.paymentStatus !== 'Menunggu Pembayaran' ||
        existing.orderStatus === 'Dibatalkan' ||
        existing.orderStatus === 'Selesai'
      ) {
        throw new Error('Metode pembayaran tidak dapat diubah karena pesanan sudah diproses atau lunas.');
      }

      const configuredBankNumber = (storeSettings.bankAccountNumber || '').trim().slice(0, 40);
      const nextVa =
        paymentMethod === 'Virtual Account'
          ? configuredBankNumber || null
          : existing.virtualAccountNumber || null;
      const nextQris = existing.qrisPayload || null;

      try {
        await updateDoc(doc(db, 'orders', orderId), {
          paymentMethod,
          virtualAccountNumber: nextVa,
          qrisPayload: nextQris,
          updatedAt: serverTimestamp(),
        });
        return {
          ...existing,
          paymentMethod,
          virtualAccountNumber: nextVa || undefined,
          qrisPayload: nextQris || undefined,
          updatedAt: new Date().toISOString(),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [orders]
  );

  // --- Admin Payment Confirmation & Order Status Updates ---

  const payOrder = useCallback(
    async (orderId: string, paymentMethod?: PaymentMethod): Promise<Order> => {
      if (!isAdminAuthenticated) throw new Error('Hanya admin yang dapat mengonfirmasi pembayaran.');
      const existing = orders.find((o) => o.id === orderId);
      if (!existing) throw new Error('Pesanan tidak ditemukan.');
      if (existing.orderStatus === 'Dibatalkan') {
        throw new Error('Pesanan yang dibatalkan tidak dapat dibayar.');
      }

      const nextStatus: OrderStatus =
        existing.orderStatus === 'Pesanan Baru' ? 'Diproses' : existing.orderStatus;
      const nextMethod = paymentMethod || existing.paymentMethod;

      try {
        await updateDoc(doc(db, 'orders', orderId), {
          paymentMethod: nextMethod,
          paymentStatus: 'Lunas',
          paidAt: serverTimestamp(),
          orderStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });
        return {
          ...existing,
          paymentMethod: nextMethod,
          paymentStatus: 'Lunas',
          paidAt: new Date().toISOString(),
          orderStatus: nextStatus,
          updatedAt: new Date().toISOString(),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [isAdminAuthenticated, orders]
  );

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      payload: { orderStatus?: OrderStatus; paymentStatus?: Order['paymentStatus'] }
    ): Promise<Order> => {
      const uid = auth.currentUser?.uid;
      if (!uid || !isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

      try {
        return await runTransaction(db, async (tx) => {
          const orderRef = doc(db, 'orders', orderId);
          const orderSnap = await tx.get(orderRef);
          if (!orderSnap.exists()) throw new Error('Pesanan tidak ditemukan.');
          const order = mapDocToOrder(orderSnap.data(), orderSnap.id);

          const isTransitionToCancel =
            payload.orderStatus === 'Dibatalkan' && order.orderStatus !== 'Dibatalkan';

          const menuRestores: Array<{
            menuSnap: Awaited<ReturnType<typeof tx.get>>;
            qty: number;
          }> = [];

          if (isTransitionToCancel) {
            const snaps = await Promise.all(
              order.items.map((it) => tx.get(doc(db, 'menuItems', it.menuId)))
            );
            for (let i = 0; i < order.items.length; i++) {
              menuRestores.push({ menuSnap: snaps[i], qty: order.items[i].qty });
            }
          }

          const nextOrderStatus = payload.orderStatus || order.orderStatus;
          const nextPaymentStatus = isTransitionToCancel
            ? 'Dibatalkan'
            : payload.paymentStatus && nextOrderStatus !== 'Dibatalkan'
            ? payload.paymentStatus
            : order.paymentStatus;

          const updateData: Record<string, unknown> = {
            orderStatus: nextOrderStatus,
            paymentStatus: nextPaymentStatus,
            updatedAt: serverTimestamp(),
          };
          if (nextPaymentStatus === 'Lunas' && !order.paidAt) {
            updateData.paidAt = serverTimestamp();
          }

          tx.update(orderRef, updateData);

          if (isTransitionToCancel) {
            for (const mr of menuRestores) {
              if (!mr.menuSnap.exists()) continue;
              const menu = mapDocToMenuItem(
                mr.menuSnap.data() as Record<string, unknown>,
                mr.menuSnap.id
              );
              const nextStock = menu.stock + mr.qty;
              tx.update(mr.menuSnap.ref, {
                stock: nextStock,
                updatedAt: serverTimestamp(),
              });
              const mvId = makeSafeId('stk');
              tx.set(doc(db, 'stockMovements', mvId), {
                id: mvId,
                menuId: menu.id,
                menuName: menu.name,
                delta: mr.qty,
                previousStock: menu.stock,
                newStock: nextStock,
                reason: `Pembatalan #${order.orderNumber}`,
                actorUid: uid,
                orderId: order.id,
                timestamp: serverTimestamp(),
              });
            }
          }

          return {
            ...order,
            orderStatus: nextOrderStatus,
            paymentStatus: nextPaymentStatus,
            updatedAt: new Date().toISOString(),
          };
        });
      } catch (err) {
        if (err instanceof Error && !err.message.includes('permission')) throw err;
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [isAdminAuthenticated]
  );

  // --- Store Settings (Admin) ---

  const updateSettings = useCallback(
    async (payload: Partial<StoreSettings>): Promise<StoreSettings> => {
      if (!isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

      const next: StoreSettings = {
        storeName:
          typeof payload.storeName === 'string' && payload.storeName.trim()
            ? payload.storeName.trim().slice(0, 100)
            : storeSettings.storeName,
        subtitle:
          typeof payload.subtitle === 'string' && payload.subtitle.trim()
            ? payload.subtitle.trim().slice(0, 240)
            : storeSettings.subtitle,
        isOpen: typeof payload.isOpen === 'boolean' ? payload.isOpen : storeSettings.isOpen,
        serviceFeePercent:
          payload.serviceFeePercent !== undefined && Number.isFinite(Number(payload.serviceFeePercent))
            ? Math.min(25, Math.max(0, Number(payload.serviceFeePercent)))
            : storeSettings.serviceFeePercent,
        qrisMerchantName:
          typeof payload.qrisMerchantName === 'string' && payload.qrisMerchantName.trim()
            ? payload.qrisMerchantName.trim().slice(0, 120)
            : storeSettings.qrisMerchantName,
        qrisImageUrl:
          typeof payload.qrisImageUrl === 'string'
            ? payload.qrisImageUrl.trim().slice(0, 500)
            : storeSettings.qrisImageUrl || '',
        bankName:
          typeof payload.bankName === 'string'
            ? payload.bankName.trim().slice(0, 60)
            : storeSettings.bankName || '',
        bankAccountNumber:
          typeof payload.bankAccountNumber === 'string'
            ? payload.bankAccountNumber.trim().slice(0, 40)
            : storeSettings.bankAccountNumber || '',
        bankAccountHolder:
          typeof payload.bankAccountHolder === 'string'
            ? payload.bankAccountHolder.trim().slice(0, 100)
            : storeSettings.bankAccountHolder || '',
        ewalletProvider:
          typeof payload.ewalletProvider === 'string'
            ? payload.ewalletProvider.trim().slice(0, 60)
            : storeSettings.ewalletProvider || '',
        ewalletNumber:
          typeof payload.ewalletNumber === 'string'
            ? payload.ewalletNumber.trim().slice(0, 40)
            : storeSettings.ewalletNumber || '',
        ewalletAccountName:
          typeof payload.ewalletAccountName === 'string'
            ? payload.ewalletAccountName.trim().slice(0, 100)
            : storeSettings.ewalletAccountName || '',
        enabledPaymentMethods:
          payload.enabledPaymentMethods !== undefined
            ? normalizeEnabledMethods(payload.enabledPaymentMethods)
            : normalizeEnabledMethods(storeSettings.enabledPaymentMethods),
      };

      try {
        await setDoc(doc(db, 'settings', 'store'), {
          ...next,
          updatedAt: serverTimestamp(),
        });
        return next;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'settings/store');
      }
    },
    [isAdminAuthenticated, storeSettings]
  );

  // --- Storage Info, Full Cloud Backup, Restore & Periodic Cleanup (Admin) ---

  const getStorageInfo = useCallback(async () => {
    if (!isAdminAuthenticated) {
      return { menuCount: 0, orderCount: 0, uploadCount: 0, totalUploadBytes: 0 };
    }
    try {
      const [menuCountSnap, orderCountSnap] = await Promise.all([
        getCountFromServer(collection(db, 'menuItems')),
        getCountFromServer(collection(db, 'orders')),
      ]);

      const mediaRefs = new Set<string>();
      if (storeSettings.qrisImageUrl?.startsWith('/media/')) {
        mediaRefs.add(storeSettings.qrisImageUrl.slice('/media/'.length));
      }
      for (const m of menuItems) {
        if (m.imageUrl.startsWith('/media/')) {
          mediaRefs.add(m.imageUrl.slice('/media/'.length));
        }
      }

      let totalUploadBytes = 0;
      const snaps = await Promise.all(
        Array.from(mediaRefs).map((id) => getDoc(doc(db, 'media', id)).catch(() => null))
      );
      let uploadCount = 0;
      for (const s of snaps) {
        if (s && s.exists()) {
          uploadCount += 1;
          const d = s.data() as { dataUrl?: string };
          totalUploadBytes += d.dataUrl ? d.dataUrl.length : 0;
        }
      }

      return {
        menuCount: menuCountSnap.data().count,
        orderCount: orderCountSnap.data().count,
        uploadCount,
        totalUploadBytes,
      };
    } catch {
      return {
        menuCount: menuItems.length,
        orderCount: orders.length,
        uploadCount: 0,
        totalUploadBytes: 0,
      };
    }
  }, [isAdminAuthenticated, menuItems, orders.length, storeSettings.qrisImageUrl]);

  const downloadBackup = useCallback(async () => {
    if (!isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

    try {
      const [menuSnap, ordersSnap, mvSnap, counterSnap] = await Promise.all([
        getDocs(query(collection(db, 'menuItems'), limit(300))),
        getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(500))),
        getDocs(query(collection(db, 'stockMovements'), orderBy('timestamp', 'desc'), limit(500))),
        getDoc(doc(db, 'counters', 'orders')),
      ]);

      const allMenus = menuSnap.docs.map((d) => mapDocToMenuItem(d.data(), d.id));
      const allOrders = ordersSnap.docs.map((d) => mapDocToOrder(d.data(), d.id));
      const allMovements = mvSnap.docs.map((d) => mapDocToMovement(d.data(), d.id));
      const orderCounter = counterSnap.exists()
        ? Number((counterSnap.data() as { value?: number }).value || 1043)
        : 1043;

      const mediaIds = new Set<string>();
      const collectMedia = (url?: string) => {
        if (url && url.startsWith('/media/')) mediaIds.add(url.slice('/media/'.length));
      };
      collectMedia(storeSettings.qrisImageUrl);
      for (const m of allMenus) collectMedia(m.imageUrl);
      for (const o of allOrders) {
        for (const it of o.items) collectMedia(it.imageUrl);
      }

      const embeddedMedia: Record<string, { dataUrl: string; filename: string }> = {};
      let totalUploadBytes = 0;
      for (const id of mediaIds) {
        const snap = await getDoc(doc(db, 'media', id)).catch(() => null);
        if (snap && snap.exists()) {
          const d = snap.data() as { dataUrl?: string; filename?: string };
          if (d.dataUrl) {
            embeddedMedia[id] = { dataUrl: d.dataUrl, filename: d.filename || `${id}.jpg` };
            totalUploadBytes += d.dataUrl.length;
          }
        }
      }

      return {
        version: 2,
        exportedAt: new Date().toISOString(),
        stats: {
          menuCount: allMenus.length,
          orderCount: allOrders.length,
          uploadCount: Object.keys(embeddedMedia).length,
          totalUploadBytes,
        },
        data: {
          menuItems: allMenus,
          orders: allOrders,
          stockMovements: allMovements,
          storeSettings,
          orderCounter,
        },
        embeddedMedia,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'backup');
    }
  }, [isAdminAuthenticated, storeSettings]);

  const restoreBackup = useCallback(
    async (backupPayload: unknown) => {
      const uid = auth.currentUser?.uid;
      if (!uid || !isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

      const body = (backupPayload || {}) as {
        data?: {
          menuItems?: MenuItem[];
          orders?: Order[];
          stockMovements?: StockMovement[];
          storeSettings?: StoreSettings;
          orderCounter?: number;
        };
        embeddedMedia?: Record<string, { dataUrl: string; filename: string }>;
        embeddedUploads?: Record<string, string>;
      };

      const incoming = body.data;
      if (
        !incoming ||
        !Array.isArray(incoming.menuItems) ||
        !Array.isArray(incoming.orders) ||
        !incoming.storeSettings
      ) {
        throw new Error('Format file backup tidak valid.');
      }

      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
      let restoredUploads = 0;

      // Support restoring version 2 embeddedMedia
      if (body.embeddedMedia && typeof body.embeddedMedia === 'object') {
        for (const [mediaId, entry] of Object.entries(body.embeddedMedia)) {
          if (!/^[a-zA-Z0-9_-]+$/.test(mediaId)) continue;
          if (!entry?.dataUrl || entry.dataUrl.length > 350000) continue;
          primeMediaCache(mediaId, entry.dataUrl);
          restoredUploads += 1;
          ops.push((b) =>
            b.set(doc(db, 'media', mediaId), {
              id: mediaId,
              dataUrl: entry.dataUrl,
              filename: (entry.filename || 'restored.jpg').slice(0, 120),
              uploadedBy: uid,
              createdAt: serverTimestamp(),
            })
          );
        }
      }

      // Support migrating legacy server v1 embeddedUploads (/uploads/file.jpg -> /media/upl_...)
      const uploadPathToMediaUrl = new Map<string, string>();
      if (body.embeddedUploads && typeof body.embeddedUploads === 'object') {
        for (const [filename, dataUrl] of Object.entries(body.embeddedUploads)) {
          if (typeof dataUrl !== 'string' || dataUrl.length > 350000) continue;
          const mediaId = makeSafeId('med');
          uploadPathToMediaUrl.set(`/uploads/${filename}`, `/media/${mediaId}`);
          primeMediaCache(mediaId, dataUrl);
          restoredUploads += 1;
          ops.push((b) =>
            b.set(doc(db, 'media', mediaId), {
              id: mediaId,
              dataUrl,
              filename: filename.slice(0, 120),
              uploadedBy: uid,
              createdAt: serverTimestamp(),
            })
          );
        }
      }

      const remapImage = (url?: string) => {
        if (!url) return '';
        return uploadPathToMediaUrl.get(url) || url;
      };

      const settings = incoming.storeSettings;
      ops.push((b) =>
        b.set(doc(db, 'settings', 'store'), {
          storeName: String(settings.storeName || DEFAULT_SETTINGS.storeName).slice(0, 100),
          subtitle: String(settings.subtitle || DEFAULT_SETTINGS.subtitle).slice(0, 240),
          isOpen: Boolean(settings.isOpen ?? true),
          serviceFeePercent: Math.min(25, Math.max(0, Number(settings.serviceFeePercent ?? 5))),
          qrisMerchantName: String(
            settings.qrisMerchantName || DEFAULT_SETTINGS.qrisMerchantName
          ).slice(0, 120),
          qrisImageUrl: remapImage(settings.qrisImageUrl).slice(0, 500),
          bankName: String(settings.bankName || '').trim().slice(0, 60),
          bankAccountNumber: String(settings.bankAccountNumber || '').trim().slice(0, 40),
          bankAccountHolder: String(settings.bankAccountHolder || '').trim().slice(0, 100),
          ewalletProvider: String(settings.ewalletProvider || '').trim().slice(0, 60),
          ewalletNumber: String(settings.ewalletNumber || '').trim().slice(0, 40),
          ewalletAccountName: String(settings.ewalletAccountName || '').trim().slice(0, 100),
          enabledPaymentMethods: normalizeEnabledMethods(settings.enabledPaymentMethods),
          updatedAt: serverTimestamp(),
        })
      );

      ops.push((b) =>
        b.set(doc(db, 'counters', 'orders'), {
          value: Math.max(1000, Math.floor(Number(incoming.orderCounter || 1043))),
          updatedAt: serverTimestamp(),
        })
      );

      for (const item of incoming.menuItems) {
        const id = /^[a-zA-Z0-9_-]+$/.test(item.id) ? item.id : makeSafeId('menu');
        ops.push((b) =>
          b.set(doc(db, 'menuItems', id), {
            id,
            name: String(item.name || 'Menu').slice(0, 120),
            category: item.category || 'Makanan Utama',
            description: String(item.description || '').slice(0, 600),
            price: Math.max(1, Math.round(Number(item.price || 1000))),
            stock: Math.max(0, Math.floor(Number(item.stock || 0))),
            unit: String(item.unit || 'porsi').slice(0, 32),
            imageUrl: remapImage(item.imageUrl).slice(0, 500),
            isAvailable: Boolean(item.isAvailable ?? true),
            featured: Boolean(item.featured),
            updatedAt: serverTimestamp(),
          })
        );
      }

      for (const ord of incoming.orders) {
        const id = /^[a-zA-Z0-9_-]+$/.test(ord.id) ? ord.id : makeSafeId('ord');
        const createdTs = ord.createdAt ? Timestamp.fromDate(new Date(ord.createdAt)) : serverTimestamp();
        const docObj: Record<string, unknown> = {
          id,
          orderNumber: String(ord.orderNumber || 'KR-1000').slice(0, 32),
          buyerUid: String(ord.buyerUid || uid).slice(0, 128),
          customerName: String(ord.customerName || 'Pelanggan').slice(0, 120),
          customerPhone: String(ord.customerPhone || '0800000000').slice(0, 40),
          orderType: ord.orderType || 'Makan di Tempat',
          tableOrAddress: String(ord.tableOrAddress || 'Meja 01').slice(0, 240),
          notes: String(ord.notes || '').slice(0, 300),
          items: Array.isArray(ord.items) ? ord.items.slice(0, 30) : [],
          subtotal: Math.max(1, Number(ord.subtotal || 1)),
          serviceFee: Math.max(0, Number(ord.serviceFee || 0)),
          total: Math.max(1, Number(ord.total || 1)),
          paymentMethod: ord.paymentMethod || 'QRIS',
          paymentStatus: ord.paymentStatus || 'Menunggu Pembayaran',
          paymentReference: String(ord.paymentReference || 'RESTORED').slice(0, 64),
          orderStatus: ord.orderStatus || 'Pesanan Baru',
          createdAt: createdTs,
          updatedAt: serverTimestamp(),
        };
        if (ord.virtualAccountNumber) docObj.virtualAccountNumber = ord.virtualAccountNumber;
        if (ord.qrisPayload) docObj.qrisPayload = ord.qrisPayload;
        if (ord.paidAt) docObj.paidAt = Timestamp.fromDate(new Date(ord.paidAt));

        ops.push((b) => b.set(doc(db, 'orders', id), docObj));
      }

      try {
        // Commit in chunks of 400 writes per batch
        for (let i = 0; i < ops.length; i += 400) {
          const batch = writeBatch(db);
          for (const fn of ops.slice(i, i + 400)) {
            fn(batch);
          }
          await batch.commit();
        }
        return {
          ok: true,
          restoredMenus: incoming.menuItems.length,
          restoredOrders: incoming.orders.length,
          restoredUploads,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'restore');
      }
    },
    [isAdminAuthenticated]
  );

  // --- Periodic Cleanup (Admin) ---

  const evaluateCleanupTargets = useCallback(
    async (opts: CleanupOptions) => {
      const cutoffMs =
        opts.retentionDays === 0
          ? Number.POSITIVE_INFINITY
          : Date.now() - opts.retentionDays * 24 * 60 * 60 * 1000;

      const [ordersSnap, mvSnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), limit(500))),
        opts.includeStockMovements
          ? getDocs(query(collection(db, 'stockMovements'), limit(500)))
          : Promise.resolve(null),
      ]);

      const orderIdsToRemove: string[] = [];
      let activeProtectedOrders = 0;
      const remainingOrderMedia = new Set<string>();

      for (const d of ordersSnap.docs) {
        const ord = mapDocToOrder(d.data(), d.id);
        const isClosed = ord.orderStatus === 'Selesai' || ord.orderStatus === 'Dibatalkan';
        if (!isClosed) {
          activeProtectedOrders += 1;
          for (const it of ord.items) {
            if (it.imageUrl.startsWith('/media/')) remainingOrderMedia.add(it.imageUrl.slice('/media/'.length));
          }
          continue;
        }
        const ts = new Date(ord.updatedAt || ord.createdAt).getTime();
        if (opts.retentionDays === 0 || (Number.isFinite(ts) && ts < cutoffMs)) {
          orderIdsToRemove.push(ord.id);
        } else {
          for (const it of ord.items) {
            if (it.imageUrl.startsWith('/media/')) remainingOrderMedia.add(it.imageUrl.slice('/media/'.length));
          }
        }
      }

      const movementIdsToRemove: string[] = [];
      if (mvSnap) {
        for (const d of mvSnap.docs) {
          const mv = mapDocToMovement(d.data(), d.id);
          const ts = new Date(mv.timestamp).getTime();
          if (opts.retentionDays === 0 || (Number.isFinite(ts) && ts < cutoffMs)) {
            movementIdsToRemove.push(mv.id);
          }
        }
      }

      return {
        orderIdsToRemove,
        movementIdsToRemove,
        activeProtectedOrders,
      };
    },
    []
  );

  const previewCleanup = useCallback(
    async (opts: CleanupOptions): Promise<CleanupPreviewResult> => {
      if (!isAdminAuthenticated) {
        return {
          matchingOrders: 0,
          matchingMovements: 0,
          unusedUploadCount: 0,
          unusedUploadBytes: 0,
          activeProtectedOrders: 0,
        };
      }
      const plan = await evaluateCleanupTargets(opts);
      return {
        matchingOrders: plan.orderIdsToRemove.length,
        matchingMovements: plan.movementIdsToRemove.length,
        unusedUploadCount: 0,
        unusedUploadBytes: 0,
        activeProtectedOrders: plan.activeProtectedOrders,
      };
    },
    [evaluateCleanupTargets, isAdminAuthenticated]
  );

  const runCleanup = useCallback(
    async (opts: CleanupOptions): Promise<CleanupExecutionResult> => {
      if (!isAdminAuthenticated) throw new Error('Sesi admin diperlukan.');

      const plan = await evaluateCleanupTargets(opts);
      const deletes: Array<ReturnType<typeof doc>> = [
        ...plan.orderIdsToRemove.map((id) => doc(db, 'orders', id)),
        ...plan.movementIdsToRemove.map((id) => doc(db, 'stockMovements', id)),
      ];

      try {
        for (let i = 0; i < deletes.length; i += 400) {
          const batch = writeBatch(db);
          for (const ref of deletes.slice(i, i + 400)) {
            batch.delete(ref);
          }
          await batch.commit();
        }
        return {
          ok: true,
          deletedOrders: plan.orderIdsToRemove.length,
          deletedMovements: plan.movementIdsToRemove.length,
          deletedUploads: 0,
          freedBytes: 0,
          remainingOrders: Math.max(0, orders.length - plan.orderIdsToRemove.length),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'cleanup');
      }
    },
    [evaluateCleanupTargets, isAdminAuthenticated, orders.length]
  );

  const refreshState = useCallback(() => {
    window.location.reload();
  }, []);

  return {
    menuItems,
    orders,
    stockMovements,
    storeSettings,
    connectedClients: 1,
    connectionState,
    isLoading,
    error,
    authReady,
    currentUser: currentUser
      ? {
          uid: currentUser.uid,
          email: currentUser.email,
          displayName: currentUser.displayName,
          emailVerified: currentUser.emailVerified,
        }
      : null,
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
  };
}
