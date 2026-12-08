import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import type {
  MenuItem,
  MenuCategory,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  StockMovement,
  StoreSettings,
  StoreSnapshot,
  WsServerEvent,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface AdminCredentialHash {
  salt: string;
  hash: string;
}

interface PersistedData {
  menuItems: MenuItem[];
  orders: Order[];
  stockMovements: StockMovement[];
  storeSettings: StoreSettings;
  orderCounter: number;
  adminCredentialHash?: AdminCredentialHash;
}

function createSeedData(): PersistedData {
  const now = new Date().toISOString();
  const oneHourAgo = new Date(Date.now() - 55 * 60 * 1000).toISOString();
  const twentyMinsAgo = new Date(Date.now() - 22 * 60 * 1000).toISOString();
  const fiveMinsAgo = new Date(Date.now() - 6 * 60 * 1000).toISOString();

  const menuItems: MenuItem[] = [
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
      updatedAt: now,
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
      updatedAt: now,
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
      updatedAt: now,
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
      updatedAt: now,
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
      updatedAt: now,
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
      updatedAt: now,
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-seed-1',
      orderNumber: 'KR-1041',
      customerName: 'Nadia Pramesti',
      customerPhone: '0812-8834-1102',
      orderType: 'Makan di Tempat',
      tableOrAddress: 'Meja 04',
      notes: 'Telur ajitama matang sedang',
      items: [
        {
          menuId: 'menu-wagyu-donburi',
          name: 'Wagyu Teriyaki Donburi',
          price: 92000,
          qty: 2,
          imageUrl: '/src/assets/images/menu_wagyu_donburi_1796702537535.jpg',
        },
        {
          menuId: 'menu-matcha-oat',
          name: 'Ceremonial Matcha Oat Latte',
          price: 44000,
          qty: 2,
          imageUrl: '/src/assets/images/menu_matcha_oat_latte_1796702538492.jpg',
        },
      ],
      subtotal: 272000,
      serviceFee: 13600,
      total: 285600,
      paymentMethod: 'QRIS',
      paymentStatus: 'Lunas',
      paymentReference: 'QRIS-KR1041-9921',
      qrisPayload: '00020101021226580016ID.KALARASA.QRIS0114KR10412856006304A1B2',
      paidAt: oneHourAgo,
      orderStatus: 'Selesai',
      createdAt: oneHourAgo,
      updatedAt: twentyMinsAgo,
    },
    {
      id: 'ord-seed-2',
      orderNumber: 'KR-1042',
      customerName: 'Bagas Prakoso',
      customerPhone: '0813-9021-4455',
      orderType: 'Ambil Sendiri',
      tableOrAddress: 'Pick-up Counter',
      notes: 'Croissant dipanaskan sebentar',
      items: [
        {
          menuId: 'menu-truffle-pasta',
          name: 'Wild Mushroom Truffle Tagliatelle',
          price: 84000,
          qty: 1,
          imageUrl: '/src/assets/images/menu_truffle_pasta_1796702539360.jpg',
        },
        {
          menuId: 'menu-butter-croissant',
          name: 'French Butter Croissant',
          price: 36000,
          qty: 2,
          imageUrl: '/src/assets/images/menu_butter_croissant_1796702538288.jpg',
        },
      ],
      subtotal: 156000,
      serviceFee: 7800,
      total: 163800,
      paymentMethod: 'Virtual Account',
      paymentStatus: 'Lunas',
      paymentReference: 'VA-KR1042-4810',
      virtualAccountNumber: '8801081390214455',
      paidAt: twentyMinsAgo,
      orderStatus: 'Diproses',
      createdAt: twentyMinsAgo,
      updatedAt: fiveMinsAgo,
    },
    {
      id: 'ord-seed-3',
      orderNumber: 'KR-1043',
      customerName: 'Sinta Wijaya',
      customerPhone: '0856-7712-9034',
      orderType: 'Kirim Kurir',
      tableOrAddress: 'Jl. Senopati No. 48, Kebayoran Baru',
      notes: 'Titip di resepsionis lobi',
      items: [
        {
          menuId: 'menu-cold-brew-500',
          name: 'Single Origin Cold Brew 500ml',
          price: 78000,
          qty: 2,
          imageUrl: '/src/assets/images/menu_cold_brew_bottle_1796702538895.jpg',
        },
      ],
      subtotal: 156000,
      serviceFee: 7800,
      total: 163800,
      paymentMethod: 'QRIS',
      paymentStatus: 'Menunggu Pembayaran',
      paymentReference: 'QRIS-KR1043-7740',
      qrisPayload: '00020101021226580016ID.KALARASA.QRIS0114KR10431638006304D9F1',
      orderStatus: 'Pesanan Baru',
      createdAt: fiveMinsAgo,
      updatedAt: fiveMinsAgo,
    },
  ];

  const stockMovements: StockMovement[] = [
    {
      id: 'stk-seed-1',
      menuId: 'menu-wagyu-donburi',
      menuName: 'Wagyu Teriyaki Donburi',
      delta: -2,
      previousStock: 20,
      newStock: 18,
      reason: 'Pesanan #KR-1041',
      timestamp: oneHourAgo,
    },
    {
      id: 'stk-seed-2',
      menuId: 'menu-butter-croissant',
      menuName: 'French Butter Croissant',
      delta: -2,
      previousStock: 11,
      newStock: 9,
      reason: 'Pesanan #KR-1042',
      timestamp: twentyMinsAgo,
    },
    {
      id: 'stk-seed-3',
      menuId: 'menu-cold-brew-500',
      menuName: 'Single Origin Cold Brew 500ml',
      delta: -2,
      previousStock: 14,
      newStock: 12,
      reason: 'Pesanan #KR-1043',
      timestamp: fiveMinsAgo,
    },
  ];

  return {
    menuItems,
    orders,
    stockMovements,
    storeSettings: {
      storeName: 'Kala Rasa',
      subtitle: 'Dapur & Ruang Seduh Harian — Pesan Langsung dari Meja atau Rumah',
      isOpen: true,
      serviceFeePercent: 5,
      qrisMerchantName: 'KALA RASA CULINARY STUDIO',
    },
    orderCounter: 1043,
  };
}

function loadStore(): PersistedData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedData;
      if (parsed && Array.isArray(parsed.menuItems) && Array.isArray(parsed.orders)) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to read store.json, recreating seed:', err);
  }
  const seed = createSeedData();
  saveStore(seed);
  return seed;
}

function saveStore(data: PersistedData): void {
  const tempFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempFile, STORE_FILE);
}

const store: PersistedData = loadStore();

const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const revokedTokens = new Set<string>();
const loginFailures = new Map<string, { count: number; resetAt: number }>();

function getConfiguredEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function hashPasscode(passcode: string): AdminCredentialHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyScrypt(passcode: string, record: AdminCredentialHash): boolean {
  const derived = crypto.scryptSync(passcode, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyEnvPasscode(passcode: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(passcode).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

function verifyAdminPasscode(passcode: string): boolean {
  const envPasscode = getConfiguredEnvPasscode();
  if (envPasscode.length > 0) {
    return verifyEnvPasscode(passcode, envPasscode);
  }
  if (store.adminCredentialHash) {
    return verifyScrypt(passcode, store.adminCredentialHash);
  }
  return false;
}

function needsAdminSetup(): boolean {
  return getConfiguredEnvPasscode().length === 0 && !store.adminCredentialHash;
}

function signAdminToken(): string {
  const jti = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', jti, exp: Date.now() + TOKEN_TTL_MS }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token?: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      role?: string;
      jti?: string;
      exp?: number;
    };
    if (parsed.role !== 'admin' || !parsed.exp || Date.now() > parsed.exp) {
      return false;
    }
    if (parsed.jti && revokedTokens.has(parsed.jti)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractBearerToken(authHeader?: string): string | undefined {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice('Bearer '.length).trim();
}

function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/uploads/') || url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getPublicSnapshot(connectedClients: number): StoreSnapshot {
  return {
    menuItems: store.menuItems,
    orders: [],
    stockMovements: [],
    storeSettings: store.storeSettings,
    connectedClients,
  };
}

function getAdminSnapshot(connectedClients: number): StoreSnapshot {
  return {
    menuItems: store.menuItems,
    orders: store.orders,
    stockMovements: store.stockMovements.slice(0, 60),
    storeSettings: store.storeSettings,
    connectedClients,
  };
}

function sanitizePublicOrderUpdate(order: Order): Order {
  return {
    ...order,
    customerName: 'Pelanggan',
    customerPhone: '',
    tableOrAddress: '',
    notes: '',
    virtualAccountNumber: undefined,
    qrisPayload: undefined,
  };
}

type AuthedWebSocket = WebSocket & { isAdmin?: boolean };

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function requireAdmin(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ): void {
    const token = extractBearerToken(req.headers.authorization);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Sesi admin tidak valid atau sudah berakhir.' });
      return;
    }
    next();
  }

  // Restore full server backup (admin only, registered before default 15mb JSON parser)
  app.post(
    '/api/admin/restore',
    requireAdmin,
    express.json({ limit: '40mb' }),
    (req, res) => {
      const body = (req.body || {}) as {
        data?: Partial<PersistedData>;
        embeddedUploads?: Record<string, string>;
      };

      const incoming = body.data;
      if (
        !incoming ||
        !Array.isArray(incoming.menuItems) ||
        !Array.isArray(incoming.orders) ||
        !incoming.storeSettings ||
        typeof incoming.storeSettings !== 'object'
      ) {
        res.status(400).json({ error: 'Format file backup tidak valid.' });
        return;
      }

      if (
        typeof incoming.storeSettings.qrisImageUrl === 'string' &&
        !isSafeImageUrl(incoming.storeSettings.qrisImageUrl.trim())
      ) {
        res.status(400).json({ error: 'URL gambar QRIS dalam backup tidak valid.' });
        return;
      }

      for (const item of incoming.menuItems) {
        if (!item || typeof item.name !== 'string' || !Number.isFinite(Number(item.price))) {
          res.status(400).json({ error: 'Data menu dalam backup tidak valid.' });
          return;
        }
        if (typeof item.imageUrl === 'string' && !isSafeImageUrl(item.imageUrl.trim())) {
          res.status(400).json({ error: `URL gambar tidak valid pada menu ${item.name}.` });
          return;
        }
      }

      let restoredUploads = 0;
      if (body.embeddedUploads && typeof body.embeddedUploads === 'object') {
        for (const [filename, dataUrl] of Object.entries(body.embeddedUploads)) {
          if (
            typeof filename !== 'string' ||
            !/^[a-zA-Z0-9_.-]+\.(png|jpg|jpeg|webp|gif)$/i.test(filename)
          ) {
            continue;
          }
          if (typeof dataUrl !== 'string') continue;
          const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
          if (!match) continue;
          const buffer = Buffer.from(match[2], 'base64');
          if (buffer.length > 8 * 1024 * 1024) continue;

          const outPath = path.resolve(UPLOADS_DIR, filename);
          if (!outPath.startsWith(UPLOADS_DIR + path.sep)) continue;
          fs.writeFileSync(outPath, buffer);
          restoredUploads += 1;
        }
      }

      store.menuItems = incoming.menuItems;
      store.orders = incoming.orders;
      store.stockMovements = Array.isArray(incoming.stockMovements) ? incoming.stockMovements : [];
      store.storeSettings = incoming.storeSettings;
      store.orderCounter = Number.isFinite(Number(incoming.orderCounter))
        ? Number(incoming.orderCounter)
        : store.orderCounter;

      saveStore(store);

      for (const client of wss.clients) {
        if (client.readyState !== WebSocket.OPEN) continue;
        const authed = client as AuthedWebSocket;
        client.send(
          JSON.stringify({
            type: 'sync:init',
            payload: authed.isAdmin
              ? getAdminSnapshot(wss.clients.size)
              : getPublicSnapshot(wss.clients.size),
          })
        );
      }

      res.json({
        ok: true,
        restoredMenus: store.menuItems.length,
        restoredOrders: store.orders.length,
        restoredUploads,
      });
    }
  );

  app.use(express.json({ limit: '15mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  function broadcast(event: WsServerEvent): void {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  function broadcastRoleScopedOrderUpdate(order: Order): void {
    const adminPayload = JSON.stringify({ type: 'order:updated', payload: order });
    const publicPayload = JSON.stringify({
      type: 'order:updated',
      payload: sanitizePublicOrderUpdate(order),
    });
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const authed = client as AuthedWebSocket;
      client.send(authed.isAdmin ? adminPayload : publicPayload);
    }
  }

  function broadcastToAdmins(event: WsServerEvent): void {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      const authed = client as AuthedWebSocket;
      if (client.readyState === WebSocket.OPEN && authed.isAdmin) {
        client.send(payload);
      }
    }
  }

  function broadcastStockUpdate(menuItem: MenuItem, movement: StockMovement): void {
    const adminPayload = JSON.stringify({
      type: 'stock:updated',
      payload: { menuItem, movement },
    });
    const publicPayload = JSON.stringify({
      type: 'stock:updated',
      payload: {
        menuItem,
        movement: { ...movement, reason: 'Pembaruan Stok' },
      },
    });
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const authed = client as AuthedWebSocket;
      client.send(authed.isAdmin ? adminPayload : publicPayload);
    }
  }

  function broadcastPresence(): void {
    broadcast({
      type: 'presence:update',
      payload: { connectedClients: wss.clients.size },
    });
  }

  wss.on('connection', (rawWs) => {
    const ws = rawWs as AuthedWebSocket;
    ws.isAdmin = false;

    const initEvent: WsServerEvent = {
      type: 'sync:init',
      payload: getPublicSnapshot(wss.clients.size),
    };
    ws.send(JSON.stringify(initEvent));
    broadcastPresence();

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; token?: string };
        if (msg.type === 'admin:auth' && verifyAdminToken(msg.token)) {
          ws.isAdmin = true;
          ws.send(
            JSON.stringify({
              type: 'sync:init',
              payload: getAdminSnapshot(wss.clients.size),
            })
          );
          return;
        }
        if (msg.type === 'admin:logout') {
          ws.isAdmin = false;
          return;
        }
        if (msg.type === 'sync:request') {
          ws.send(
            JSON.stringify({
              type: 'sync:init',
              payload: ws.isAdmin
                ? getAdminSnapshot(wss.clients.size)
                : getPublicSnapshot(wss.clients.size),
            })
          );
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      broadcastPresence();
    });
  });

  // --- API Routes ---

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, connectedClients: wss.clients.size });
  });

  app.get('/api/state', (_req, res) => {
    res.json(getPublicSnapshot(wss.clients.size));
  });

  // Admin auth status, first-run claim, login, and logout
  app.get('/api/admin/status', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    res.json({
      needsSetup: needsAdminSetup(),
      authenticated: verifyAdminToken(token),
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    if (!needsAdminSetup()) {
      res.status(409).json({ error: 'Kata sandi admin sudah diatur sebelumnya.' });
      return;
    }
    const { passcode } = (req.body || {}) as { passcode?: string };
    if (typeof passcode !== 'string' || passcode.trim().length < 4) {
      res.status(400).json({ error: 'Kata sandi minimal 4 karakter.' });
      return;
    }
    store.adminCredentialHash = hashPasscode(passcode);
    saveStore(store);
    const token = signAdminToken();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    if (needsAdminSetup()) {
      res.status(409).json({ error: 'Atur kata sandi admin terlebih dahulu.' });
      return;
    }
    const clientIp = req.ip || 'unknown';
    const now = Date.now();
    const record = loginFailures.get(clientIp);
    if (record && record.resetAt > now && record.count >= 10) {
      res.status(429).json({ error: 'Terlalu banyak percobaan masuk. Tunggu 1 menit.' });
      return;
    }

    const { passcode } = (req.body || {}) as { passcode?: string };
    if (typeof passcode !== 'string' || !verifyAdminPasscode(passcode)) {
      const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
      loginFailures.set(clientIp, {
        count: nextCount,
        resetAt: record && record.resetAt > now ? record.resetAt : now + 60_000,
      });
      res.status(401).json({ error: 'Kata sandi admin tidak sesuai.' });
      return;
    }

    loginFailures.delete(clientIp);
    const token = signAdminToken();
    res.json({ token });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (token && verifyAdminToken(token)) {
      try {
        const [payloadB64] = token.split('.');
        const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
          jti?: string;
        };
        if (parsed.jti) revokedTokens.add(parsed.jti);
      } catch {
        // Ignore malformed token on logout
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/state', requireAdmin, (_req, res) => {
    res.json(getAdminSnapshot(wss.clients.size));
  });

  app.get('/api/admin/storage', requireAdmin, (_req, res) => {
    let uploadCount = 0;
    let totalUploadBytes = 0;
    try {
      const files = fs.readdirSync(UPLOADS_DIR);
      for (const file of files) {
        const full = path.resolve(UPLOADS_DIR, file);
        if (!full.startsWith(UPLOADS_DIR + path.sep)) continue;
        const stat = fs.statSync(full);
        if (stat.isFile()) {
          uploadCount += 1;
          totalUploadBytes += stat.size;
        }
      }
    } catch {
      // Ignore missing directory
    }
    res.json({
      menuCount: store.menuItems.length,
      orderCount: store.orders.length,
      uploadCount,
      totalUploadBytes,
    });
  });

  app.get('/api/admin/backup', requireAdmin, (_req, res) => {
    const embeddedUploads: Record<string, string> = {};
    let totalUploadBytes = 0;
    try {
      const files = fs.readdirSync(UPLOADS_DIR);
      for (const file of files) {
        if (!/\.(png|jpg|jpeg|webp|gif)$/i.test(file)) continue;
        const full = path.resolve(UPLOADS_DIR, file);
        if (!full.startsWith(UPLOADS_DIR + path.sep)) continue;
        const stat = fs.statSync(full);
        if (!stat.isFile() || stat.size > 8 * 1024 * 1024) continue;
        const ext = path.extname(file).slice(1).toLowerCase();
        const mime = ext === 'jpg' ? 'jpeg' : ext;
        const b64 = fs.readFileSync(full).toString('base64');
        embeddedUploads[file] = `data:image/${mime};base64,${b64}`;
        totalUploadBytes += stat.size;
      }
    } catch {
      // Ignore read errors on empty uploads
    }

    res.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      stats: {
        menuCount: store.menuItems.length,
        orderCount: store.orders.length,
        uploadCount: Object.keys(embeddedUploads).length,
        totalUploadBytes,
      },
      data: {
        menuItems: store.menuItems,
        orders: store.orders,
        stockMovements: store.stockMovements,
        storeSettings: store.storeSettings,
        orderCounter: store.orderCounter,
      },
      embeddedUploads,
    });
  });

  function evaluatePeriodicCleanup(opts: {
    retentionDays: number;
    includeStockMovements: boolean;
    cleanUnusedUploads: boolean;
  }) {
    const cutoffMs =
      opts.retentionDays === 0
        ? Number.POSITIVE_INFINITY
        : Date.now() - opts.retentionDays * 24 * 60 * 60 * 1000;

    const ordersToRemove = new Set<string>();
    let activeProtectedOrders = 0;

    for (const o of store.orders) {
      const isClosed = o.orderStatus === 'Selesai' || o.orderStatus === 'Dibatalkan';
      if (!isClosed) {
        activeProtectedOrders += 1;
        continue;
      }
      const orderTs = new Date(o.updatedAt || o.createdAt).getTime();
      if (opts.retentionDays === 0 || (Number.isFinite(orderTs) && orderTs < cutoffMs)) {
        ordersToRemove.add(o.id);
      }
    }

    const movementsToRemove = new Set<string>();
    if (opts.includeStockMovements) {
      for (const mv of store.stockMovements) {
        const mvTs = new Date(mv.timestamp).getTime();
        if (opts.retentionDays === 0 || (Number.isFinite(mvTs) && mvTs < cutoffMs)) {
          movementsToRemove.add(mv.id);
        }
      }
    }

    const unusedUploadFiles: Array<{ filename: string; bytes: number }> = [];
    if (opts.cleanUnusedUploads) {
      const referencedUploads = new Set<string>();
      const addRef = (url?: string) => {
        if (typeof url === 'string' && url.startsWith('/uploads/')) {
          referencedUploads.add(url.slice('/uploads/'.length));
        }
      };
      addRef(store.storeSettings.qrisImageUrl);
      for (const m of store.menuItems) addRef(m.imageUrl);
      for (const o of store.orders) {
        if (ordersToRemove.has(o.id)) continue;
        for (const it of o.items) addRef(it.imageUrl);
      }

      try {
        const files = fs.readdirSync(UPLOADS_DIR);
        for (const file of files) {
          if (!/^[a-zA-Z0-9_.-]+\.(png|jpg|jpeg|webp|gif)$/i.test(file)) continue;
          if (referencedUploads.has(file)) continue;
          const full = path.resolve(UPLOADS_DIR, file);
          if (!full.startsWith(UPLOADS_DIR + path.sep)) continue;
          const stat = fs.statSync(full);
          if (stat.isFile()) {
            unusedUploadFiles.push({ filename: file, bytes: stat.size });
          }
        }
      } catch {
        // Ignore directory read issues
      }
    }

    return {
      ordersToRemove,
      movementsToRemove,
      unusedUploadFiles,
      activeProtectedOrders,
    };
  }

  function parseCleanupPayload(body: unknown): {
    retentionDays: 0 | 7 | 30 | 90;
    includeStockMovements: boolean;
    cleanUnusedUploads: boolean;
  } | null {
    const raw = (body || {}) as {
      retentionDays?: unknown;
      includeStockMovements?: unknown;
      cleanUnusedUploads?: unknown;
    };
    const days = Number(raw.retentionDays);
    if (days !== 0 && days !== 7 && days !== 30 && days !== 90) {
      return null;
    }
    return {
      retentionDays: days,
      includeStockMovements: raw.includeStockMovements !== false,
      cleanUnusedUploads: Boolean(raw.cleanUnusedUploads),
    };
  }

  app.post('/api/admin/cleanup/preview', requireAdmin, (req, res) => {
    const parsed = parseCleanupPayload(req.body);
    if (!parsed) {
      res.status(400).json({ error: 'Pilihan periode pembersihan tidak valid.' });
      return;
    }
    const plan = evaluatePeriodicCleanup(parsed);
    const unusedUploadBytes = plan.unusedUploadFiles.reduce((sum, f) => sum + f.bytes, 0);
    res.json({
      matchingOrders: plan.ordersToRemove.size,
      matchingMovements: plan.movementsToRemove.size,
      unusedUploadCount: plan.unusedUploadFiles.length,
      unusedUploadBytes,
      activeProtectedOrders: plan.activeProtectedOrders,
    });
  });

  app.post('/api/admin/cleanup', requireAdmin, (req, res) => {
    const parsed = parseCleanupPayload(req.body);
    if (!parsed) {
      res.status(400).json({ error: 'Pilihan periode pembersihan tidak valid.' });
      return;
    }

    const plan = evaluatePeriodicCleanup(parsed);

    if (plan.ordersToRemove.size > 0) {
      store.orders = store.orders.filter((o) => !plan.ordersToRemove.has(o.id));
    }
    if (plan.movementsToRemove.size > 0) {
      store.stockMovements = store.stockMovements.filter(
        (mv) => !plan.movementsToRemove.has(mv.id)
      );
    }

    let deletedUploads = 0;
    let freedBytes = 0;
    for (const f of plan.unusedUploadFiles) {
      const full = path.resolve(UPLOADS_DIR, f.filename);
      if (!full.startsWith(UPLOADS_DIR + path.sep)) continue;
      try {
        if (fs.existsSync(full)) {
          fs.unlinkSync(full);
          deletedUploads += 1;
          freedBytes += f.bytes;
        }
      } catch {
        // Ignore individual unlink failures
      }
    }

    saveStore(store);

    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const authed = client as AuthedWebSocket;
      client.send(
        JSON.stringify({
          type: 'sync:init',
          payload: authed.isAdmin
            ? getAdminSnapshot(wss.clients.size)
            : getPublicSnapshot(wss.clients.size),
        })
      );
    }

    res.json({
      ok: true,
      deletedOrders: plan.ordersToRemove.size,
      deletedMovements: plan.movementsToRemove.size,
      deletedUploads,
      freedBytes,
      remainingOrders: store.orders.length,
    });
  });

  // Customer own-order tracking (requires matching order id + paymentReference)
  app.post('/api/orders/track', (req, res) => {
    const { refs } = (req.body || {}) as {
      refs?: Array<{ id?: string; paymentReference?: string }>;
    };
    if (!Array.isArray(refs)) {
      res.json({ orders: [] });
      return;
    }
    const matched = store.orders.filter((o) =>
      refs.some(
        (r) => r && typeof r.id === 'string' && r.id === o.id && r.paymentReference === o.paymentReference
      )
    );
    res.json({ orders: matched });
  });

  // Upload image as base64 data URL and persist to disk (admin only)
  app.post('/api/upload', requireAdmin, (req, res) => {
    const { dataUrl, filename } = req.body as { dataUrl?: string; filename?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Data gambar tidak valid.' });
      return;
    }

    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Format gambar harus PNG, JPG, WEBP, atau GIF.' });
      return;
    }

    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 8 * 1024 * 1024) {
      res.status(413).json({ error: 'Ukuran gambar maksimal 8 MB.' });
      return;
    }

    const safeBase = (filename || 'menu')
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 32);
    const outName = `${safeBase || 'menu'}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
    const outPath = path.resolve(UPLOADS_DIR, outName);
    if (!outPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }

    fs.writeFileSync(outPath, buffer);
    res.status(201).json({ imageUrl: `/uploads/${outName}` });
  });

  // Create menu item (admin only)
  app.post('/api/menu', requireAdmin, (req, res) => {
    const body = req.body as Partial<MenuItem>;
    const name = (body.name || '').trim();
    const price = Number(body.price);
    const stock = Math.max(0, Math.floor(Number(body.stock ?? 0)));
    const rawImageUrl = (body.imageUrl || '').trim();

    if (!name || !Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Nama menu dan harga yang valid wajib diisi.' });
      return;
    }
    if (!isSafeImageUrl(rawImageUrl)) {
      res.status(400).json({ error: 'URL foto menu tidak valid.' });
      return;
    }

    const validCategories: MenuCategory[] = [
      'Makanan Utama',
      'Kopi & Minuman',
      'Pastry & Camilan',
      'Kemasan / Pantry',
    ];
    const category: MenuCategory = validCategories.includes(body.category as MenuCategory)
      ? (body.category as MenuCategory)
      : 'Makanan Utama';

    const now = new Date().toISOString();
    const newItem: MenuItem = {
      id: `menu-${crypto.randomUUID().slice(0, 8)}`,
      name,
      category,
      description: (body.description || '').trim() || 'Menu pilihan dapur harian.',
      price: Math.round(price),
      stock,
      unit: (body.unit || 'porsi').trim() || 'porsi',
      imageUrl: rawImageUrl,
      isAvailable: body.isAvailable !== undefined ? Boolean(body.isAvailable) : true,
      featured: Boolean(body.featured),
      updatedAt: now,
    };

    store.menuItems.unshift(newItem);
    const movement: StockMovement = {
      id: `stk-${crypto.randomUUID().slice(0, 8)}`,
      menuId: newItem.id,
      menuName: newItem.name,
      delta: stock,
      previousStock: 0,
      newStock: stock,
      reason: 'Menu Baru Ditambahkan',
      timestamp: now,
    };
    store.stockMovements.unshift(movement);
    saveStore(store);

    broadcast({ type: 'menu:created', payload: newItem });
    broadcastStockUpdate(newItem, movement);
    res.status(201).json(newItem);
  });

  // Update menu item details (admin only)
  app.patch('/api/menu/:id', requireAdmin, (req, res) => {
    const item = store.menuItems.find((m) => m.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }

    const body = req.body as Partial<MenuItem>;
    if (typeof body.imageUrl === 'string' && !isSafeImageUrl(body.imageUrl.trim())) {
      res.status(400).json({ error: 'URL foto menu tidak valid.' });
      return;
    }

    const previousStock = item.stock;
    if (typeof body.name === 'string' && body.name.trim()) item.name = body.name.trim();
    if (typeof body.category === 'string') item.category = body.category as MenuCategory;
    if (typeof body.description === 'string') item.description = body.description.trim();
    if (body.price !== undefined && Number.isFinite(Number(body.price)) && Number(body.price) > 0) {
      item.price = Math.round(Number(body.price));
    }
    if (typeof body.unit === 'string' && body.unit.trim()) item.unit = body.unit.trim();
    if (typeof body.imageUrl === 'string') item.imageUrl = body.imageUrl.trim();
    if (typeof body.isAvailable === 'boolean') item.isAvailable = body.isAvailable;
    if (typeof body.featured === 'boolean') item.featured = body.featured;
    if (body.stock !== undefined && Number.isFinite(Number(body.stock))) {
      item.stock = Math.max(0, Math.floor(Number(body.stock)));
    }
    item.updatedAt = new Date().toISOString();

    let movement: StockMovement | null = null;
    if (item.stock !== previousStock) {
      movement = {
        id: `stk-${crypto.randomUUID().slice(0, 8)}`,
        menuId: item.id,
        menuName: item.name,
        delta: item.stock - previousStock,
        previousStock,
        newStock: item.stock,
        reason: 'Penyesuaian Detail Menu',
        timestamp: item.updatedAt,
      };
      store.stockMovements.unshift(movement);
    }

    saveStore(store);
    broadcast({ type: 'menu:updated', payload: item });
    if (movement) {
      broadcastStockUpdate(item, movement);
    }
    res.json(item);
  });

  // Atomic stock adjustment (admin only)
  app.patch('/api/menu/:id/stock', requireAdmin, (req, res) => {
    const item = store.menuItems.find((m) => m.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }

    const { delta, absoluteStock, reason } = req.body as {
      delta?: number;
      absoluteStock?: number;
      reason?: string;
    };

    const previousStock = item.stock;
    let nextStock = previousStock;

    if (absoluteStock !== undefined && Number.isFinite(Number(absoluteStock))) {
      nextStock = Math.max(0, Math.floor(Number(absoluteStock)));
    } else if (delta !== undefined && Number.isFinite(Number(delta))) {
      nextStock = Math.max(0, previousStock + Math.trunc(Number(delta)));
    } else {
      res.status(400).json({ error: 'Nilai perubahan stok tidak valid.' });
      return;
    }

    const now = new Date().toISOString();
    item.stock = nextStock;
    item.updatedAt = now;

    const movement: StockMovement = {
      id: `stk-${crypto.randomUUID().slice(0, 8)}`,
      menuId: item.id,
      menuName: item.name,
      delta: nextStock - previousStock,
      previousStock,
      newStock: nextStock,
      reason: (reason || '').trim() || (nextStock >= previousStock ? 'Restok Admin' : 'Koreksi Stok Admin'),
      timestamp: now,
    };

    store.stockMovements.unshift(movement);
    saveStore(store);

    broadcastStockUpdate(item, movement);
    res.json({ menuItem: item, movement });
  });

  // Delete menu item (admin only)
  app.delete('/api/menu/:id', requireAdmin, (req, res) => {
    const idx = store.menuItems.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }
    const [removed] = store.menuItems.splice(idx, 1);
    saveStore(store);
    broadcast({ type: 'menu:deleted', payload: { id: removed.id } });
    res.json({ ok: true, id: removed.id });
  });

  // Create order & atomically deduct stock
  app.post('/api/orders', (req, res) => {
    if (!store.storeSettings.isOpen) {
      res.status(409).json({ error: 'Toko sedang tutup sementara. Silakan coba lagi nanti.' });
      return;
    }

    const body = req.body as {
      customerName?: string;
      customerPhone?: string;
      orderType?: OrderType;
      tableOrAddress?: string;
      notes?: string;
      paymentMethod?: PaymentMethod;
      items?: Array<{ menuId: string; qty: number }>;
    };

    const customerName = (body.customerName || '').trim();
    const customerPhone = (body.customerPhone || '').trim();
    const orderType: OrderType = body.orderType || 'Makan di Tempat';
    const tableOrAddress = (body.tableOrAddress || '').trim();
    const paymentMethod: PaymentMethod = body.paymentMethod || 'QRIS';
    const requestedItems = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !customerPhone) {
      res.status(400).json({ error: 'Nama pemesan dan nomor WhatsApp wajib diisi.' });
      return;
    }
    if (requestedItems.length === 0) {
      res.status(400).json({ error: 'Keranjang belanja masih kosong.' });
      return;
    }

    // Validate all requested items before mutating state (atomic check)
    const resolvedItems: Array<{ menu: MenuItem; qty: number }> = [];
    for (const reqItem of requestedItems) {
      const qty = Math.floor(Number(reqItem.qty));
      if (!reqItem.menuId || !Number.isFinite(qty) || qty <= 0) {
        res.status(400).json({ error: 'Jumlah pesanan tidak valid.' });
        return;
      }
      const menu = store.menuItems.find((m) => m.id === reqItem.menuId);
      if (!menu) {
        res.status(404).json({ error: 'Salah satu menu tidak lagi tersedia.' });
        return;
      }
      if (!menu.isAvailable) {
        res.status(409).json({ error: `${menu.name} sedang dinonaktifkan oleh dapur.` });
        return;
      }
      if (menu.stock < qty) {
        res.status(409).json({
          error: `Stok ${menu.name} hanya tersisa ${menu.stock} ${menu.unit}.`,
        });
        return;
      }
      resolvedItems.push({ menu, qty });
    }

    store.orderCounter += 1;
    const orderNumber = `KR-${store.orderCounter}`;
    const now = new Date().toISOString();

    const orderItems: OrderItem[] = [];
    let subtotal = 0;
    const movementsToBroadcast: Array<{ menuItem: MenuItem; movement: StockMovement }> = [];

    for (const { menu, qty } of resolvedItems) {
      const previousStock = menu.stock;
      menu.stock = previousStock - qty;
      menu.updatedAt = now;

      const movement: StockMovement = {
        id: `stk-${crypto.randomUUID().slice(0, 8)}`,
        menuId: menu.id,
        menuName: menu.name,
        delta: -qty,
        previousStock,
        newStock: menu.stock,
        reason: `Pesanan #${orderNumber}`,
        timestamp: now,
      };
      store.stockMovements.unshift(movement);
      movementsToBroadcast.push({ menuItem: menu, movement });

      subtotal += menu.price * qty;
      orderItems.push({
        menuId: menu.id,
        name: menu.name,
        price: menu.price,
        qty,
        imageUrl: menu.imageUrl,
      });
    }

    const serviceFee = Math.round(subtotal * (store.storeSettings.serviceFeePercent / 100));
    const total = subtotal + serviceFee;
    const refSuffix = crypto.randomInt(1000, 9999);
    const paymentReference = `${paymentMethod.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, 'PAY')}-${orderNumber}-${refSuffix}`;

    const newOrder: Order = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      orderNumber,
      customerName,
      customerPhone,
      orderType,
      tableOrAddress: tableOrAddress || (orderType === 'Ambil Sendiri' ? 'Pick-up Counter' : 'Meja 01'),
      notes: (body.notes || '').trim(),
      items: orderItems,
      subtotal,
      serviceFee,
      total,
      paymentMethod,
      paymentStatus: 'Menunggu Pembayaran',
      paymentReference,
      virtualAccountNumber:
        paymentMethod === 'Virtual Account'
          ? `8801${customerPhone.replace(/\D/g, '').slice(-10).padStart(10, '0')}`
          : undefined,
      qrisPayload:
        paymentMethod === 'QRIS'
          ? `00020101021226580016ID.KALARASA.QRIS0114${orderNumber}${total}6304${refSuffix}`
          : undefined,
      orderStatus: 'Pesanan Baru',
      createdAt: now,
      updatedAt: now,
    };

    store.orders.unshift(newOrder);
    saveStore(store);

    for (const m of movementsToBroadcast) {
      broadcastStockUpdate(m.menuItem, m.movement);
    }
    broadcastToAdmins({ type: 'order:created', payload: newOrder });

    res.status(201).json(newOrder);
  });

  // Admin-only payment confirmation endpoint (cash, QRIS, VA, or e-wallet)
  app.post('/api/orders/:id/pay', requireAdmin, (req, res) => {
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (order.orderStatus === 'Dibatalkan') {
      res.status(409).json({ error: 'Pesanan yang dibatalkan tidak dapat dibayar.' });
      return;
    }

    const { paymentMethod } = (req.body || {}) as { paymentMethod?: PaymentMethod };
    if (paymentMethod) {
      order.paymentMethod = paymentMethod;
    }

    const now = new Date().toISOString();
    order.paymentStatus = 'Lunas';
    order.paidAt = now;
    if (order.orderStatus === 'Pesanan Baru') {
      order.orderStatus = 'Diproses';
    }
    order.updatedAt = now;

    saveStore(store);
    broadcastRoleScopedOrderUpdate(order);
    res.json(order);
  });

  // Buyer-facing payment method switch while payment is still pending
  app.patch('/api/orders/:id/payment-method', (req, res) => {
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    const { paymentMethod, paymentReference } = (req.body || {}) as {
      paymentMethod?: PaymentMethod;
      paymentReference?: string;
    };

    if (!paymentReference || paymentReference !== order.paymentReference) {
      res.status(403).json({ error: 'Referensi pesanan tidak valid.' });
      return;
    }

    if (order.paymentStatus !== 'Menunggu Pembayaran' || order.orderStatus === 'Dibatalkan' || order.orderStatus === 'Selesai') {
      res.status(409).json({ error: 'Metode pembayaran tidak dapat diubah karena pesanan sudah diproses atau lunas.' });
      return;
    }

    const validMethods: PaymentMethod[] = ['QRIS', 'Virtual Account', 'E-Wallet', 'Tunai / Kasir'];
    if (!paymentMethod || !validMethods.includes(paymentMethod)) {
      res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
      return;
    }

    order.paymentMethod = paymentMethod;
    if (paymentMethod === 'Virtual Account' && !order.virtualAccountNumber) {
      order.virtualAccountNumber = `8801${order.customerPhone.replace(/\D/g, '').slice(-10).padStart(10, '0')}`;
    }
    if (paymentMethod === 'QRIS' && !order.qrisPayload) {
      const refSuffix = order.paymentReference.split('-').pop() || '0000';
      order.qrisPayload = `00020101021226580016ID.KALARASA.QRIS0114${order.orderNumber}${order.total}6304${refSuffix}`;
    }
    order.updatedAt = new Date().toISOString();

    saveStore(store);
    broadcastRoleScopedOrderUpdate(order);
    res.json(order);
  });

  // Update order status (admin only, with automatic stock restoration if cancelled)
  app.patch('/api/orders/:id/status', requireAdmin, (req, res) => {
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    const { orderStatus, paymentStatus } = req.body as {
      orderStatus?: OrderStatus;
      paymentStatus?: Order['paymentStatus'];
    };

    const now = new Date().toISOString();
    const prevOrderStatus = order.orderStatus;
    const movementsToBroadcast: Array<{ menuItem: MenuItem; movement: StockMovement }> = [];

    if (orderStatus) {
      order.orderStatus = orderStatus;
      if (orderStatus === 'Dibatalkan' && prevOrderStatus !== 'Dibatalkan') {
        order.paymentStatus = 'Dibatalkan';
        for (const item of order.items) {
          const menu = store.menuItems.find((m) => m.id === item.menuId);
          if (menu) {
            const previousStock = menu.stock;
            menu.stock += item.qty;
            menu.updatedAt = now;
            const movement: StockMovement = {
              id: `stk-${crypto.randomUUID().slice(0, 8)}`,
              menuId: menu.id,
              menuName: menu.name,
              delta: item.qty,
              previousStock,
              newStock: menu.stock,
              reason: `Pembatalan #${order.orderNumber}`,
              timestamp: now,
            };
            store.stockMovements.unshift(movement);
            movementsToBroadcast.push({ menuItem: menu, movement });
          }
        }
      }
    }

    if (paymentStatus && order.orderStatus !== 'Dibatalkan') {
      order.paymentStatus = paymentStatus;
      if (paymentStatus === 'Lunas' && !order.paidAt) {
        order.paidAt = now;
      }
    }

    order.updatedAt = now;
    saveStore(store);

    for (const m of movementsToBroadcast) {
      broadcastStockUpdate(m.menuItem, m.movement);
    }
    broadcastRoleScopedOrderUpdate(order);
    res.json(order);
  });

  // Update store settings (admin only)
  app.patch('/api/settings', requireAdmin, (req, res) => {
    const body = req.body as Partial<StoreSettings>;
    if (typeof body.qrisImageUrl === 'string' && !isSafeImageUrl(body.qrisImageUrl.trim())) {
      res.status(400).json({ error: 'URL gambar QRIS tidak valid.' });
      return;
    }

    if (typeof body.storeName === 'string' && body.storeName.trim()) {
      store.storeSettings.storeName = body.storeName.trim();
    }
    if (typeof body.subtitle === 'string' && body.subtitle.trim()) {
      store.storeSettings.subtitle = body.subtitle.trim();
    }
    if (typeof body.isOpen === 'boolean') {
      store.storeSettings.isOpen = body.isOpen;
    }
    if (body.serviceFeePercent !== undefined && Number.isFinite(Number(body.serviceFeePercent))) {
      store.storeSettings.serviceFeePercent = Math.min(25, Math.max(0, Number(body.serviceFeePercent)));
    }
    if (typeof body.qrisMerchantName === 'string' && body.qrisMerchantName.trim()) {
      store.storeSettings.qrisMerchantName = body.qrisMerchantName.trim();
    }
    if (typeof body.qrisImageUrl === 'string') {
      store.storeSettings.qrisImageUrl = body.qrisImageUrl.trim();
    }

    saveStore(store);
    broadcast({ type: 'settings:updated', payload: store.storeSettings });
    res.json(store.storeSettings);
  });

  // --- Vite / Static Frontend ---
  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
