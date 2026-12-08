import React, { useEffect, useState } from 'react';
import { X, Plus, Minus, Trash2, ArrowRight, QrCode, Building2, Wallet, Banknote } from 'lucide-react';
import type { MenuItem, OrderType, PaymentMethod, StoreSettings } from '../types';
import { formatRupiah } from '../utils/format';
import { MenuImage } from './MenuImage';

export interface CartEntry {
  menuId: string;
  qty: number;
}

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartEntry[];
  menuItems: MenuItem[];
  storeSettings: StoreSettings;
  onUpdateQty: (menuId: string, qty: number) => void;
  onRemoveItem: (menuId: string) => void;
  currentUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified: boolean;
  } | null;
  onSignInBuyer: () => Promise<void>;
  onSubmitOrder: (payload: {
    customerName: string;
    customerPhone: string;
    orderType: OrderType;
    tableOrAddress: string;
    notes: string;
    paymentMethod: PaymentMethod;
  }) => Promise<void>;
}

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  label: string;
  icon: typeof QrCode;
}> = [
  { id: 'QRIS', label: 'QRIS Instan', icon: QrCode },
  { id: 'Virtual Account', label: 'Transfer Bank', icon: Building2 },
  { id: 'E-Wallet', label: 'E-Wallet (GoPay / DANA / OVO)', icon: Wallet },
  { id: 'Tunai / Kasir', label: 'Bayar di Kasir / COD', icon: Banknote },
];

function isMethodConfigured(method: PaymentMethod, settings: StoreSettings): boolean {
  if (method === 'QRIS') return Boolean(settings.qrisImageUrl?.trim());
  if (method === 'Virtual Account') return Boolean(settings.bankAccountNumber?.trim());
  if (method === 'E-Wallet') return Boolean(settings.ewalletNumber?.trim());
  return true;
}

function getMethodDescription(method: PaymentMethod, settings: StoreSettings): string {
  if (!isMethodConfigured(method, settings)) {
    return 'Belum diatur oleh pemilik toko';
  }
  if (method === 'QRIS') {
    return `Scan QRIS resmi ${settings.qrisMerchantName}`;
  }
  if (method === 'Virtual Account') {
    const bank = settings.bankName?.trim() || 'Bank';
    const rek = settings.bankAccountNumber?.trim() || '';
    const holder = settings.bankAccountHolder?.trim();
    return `${bank} · ${rek}${holder ? ` (a.n. ${holder})` : ''}`;
  }
  if (method === 'E-Wallet') {
    const prov = settings.ewalletProvider?.trim() || 'E-Wallet';
    const num = settings.ewalletNumber?.trim() || '';
    const holder = settings.ewalletAccountName?.trim();
    return `${prov} · ${num}${holder ? ` (a.n. ${holder})` : ''}`;
  }
  return 'Bayar langsung ke kasir atau kurir saat terima pesanan';
}

export function CartCheckoutDrawer({
  isOpen,
  onClose,
  cart,
  menuItems,
  storeSettings,
  onUpdateQty,
  onRemoveItem,
  currentUser,
  onSignInBuyer,
  onSubmitOrder,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('Makan di Tempat');
  const [tableOrAddress, setTableOrAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [nameInitialized, setNameInitialized] = useState(false);

  const enabledMethods: PaymentMethod[] =
    storeSettings.enabledPaymentMethods && storeSettings.enabledPaymentMethods.length > 0
      ? storeSettings.enabledPaymentMethods
      : ['QRIS', 'Virtual Account', 'E-Wallet', 'Tunai / Kasir'];

  const visiblePaymentOptions = PAYMENT_OPTIONS.filter((opt) =>
    enabledMethods.includes(opt.id)
  );

  useEffect(() => {
    const currentIsSelectable =
      enabledMethods.includes(paymentMethod) && isMethodConfigured(paymentMethod, storeSettings);
    if (!currentIsSelectable) {
      const firstReady = visiblePaymentOptions.find((opt) =>
        isMethodConfigured(opt.id, storeSettings)
      );
      if (firstReady) {
        setPaymentMethod(firstReady.id);
      }
    }
  }, [enabledMethods, paymentMethod, storeSettings, visiblePaymentOptions]);

  useEffect(() => {
    if (!nameInitialized && currentUser?.displayName && !customerName) {
      setCustomerName(currentUser.displayName);
      setNameInitialized(true);
    }
  }, [currentUser?.displayName, customerName, nameInitialized]);

  if (!isOpen) return null;

  const resolvedCart = cart
    .map((entry) => {
      const menu = menuItems.find((m) => m.id === entry.menuId);
      return menu ? { menu, qty: entry.qty } : null;
    })
    .filter((x): x is { menu: MenuItem; qty: number } => x !== null);

  const subtotal = resolvedCart.reduce((acc, item) => acc + item.menu.price * item.qty, 0);
  const serviceFee = Math.round(subtotal * (storeSettings.serviceFeePercent / 100));
  const total = subtotal + serviceFee;

  const handleBuyerGoogleSignIn = async () => {
    setFormError(null);
    setSigningIn(true);
    try {
      await onSignInBuyer();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!currentUser || !currentUser.emailVerified) {
      setFormError('Silakan masuk dengan akun Google terlebih dahulu sebelum membuat pesanan.');
      return;
    }
    if (!enabledMethods.includes(paymentMethod) || !isMethodConfigured(paymentMethod, storeSettings)) {
      setFormError('Metode pembayaran yang dipilih belum tersedia. Silakan pilih metode lain.');
      return;
    }
    const effectiveName = (customerName.trim() || currentUser.displayName || '').trim();
    if (!effectiveName || !customerPhone.trim()) {
      setFormError('Nama pemesan dan nomor WhatsApp wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitOrder({
        customerName: effectiveName,
        customerPhone: customerPhone.trim(),
        orderType,
        tableOrAddress: tableOrAddress.trim(),
        notes: notes.trim(),
        paymentMethod,
      });
      setStep('cart');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="Keranjang Belanja">
      <div className="absolute inset-0" onClick={onClose} />
      <aside className="relative z-10 flex flex-col w-full max-w-md bg-[#FAF9F7] h-full border-l border-[#E6E2DC]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E6E2DC] bg-white">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#161615]">
              {step === 'cart' ? 'Keranjang Pesanan' : 'Detail & Pembayaran'}
            </h2>
            <p className="text-xs text-[#6B6760] mt-0.5 tabular-nums">
              {resolvedCart.reduce((s, i) => s + i.qty, 0)} item dipilih
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#6B6760] hover:text-[#161615] hover:bg-[#F3F1ED] transition-colors"
            aria-label="Tutup keranjang"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {resolvedCart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="font-display text-lg font-medium text-[#161615]">
                Keranjang masih kosong
              </p>
              <p className="text-sm text-[#6B6760] mt-1 max-w-xs">
                Pilih hidangan atau minuman dari etalase untuk mulai memesan.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 px-5 py-2.5 rounded-lg bg-[#114B36] text-white text-sm font-medium hover:bg-[#0D3B2A] transition-colors"
              >
                Jelajahi Menu
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="divide-y divide-[#E6E2DC]">
              {resolvedCart.map(({ menu, qty }) => {
                const stockLimitReached = qty >= menu.stock;
                return (
                  <div key={menu.id} className="py-4 flex gap-4">
                    <div className="w-20 h-16 rounded-lg overflow-hidden bg-[#F3F1ED] shrink-0">
                      <MenuImage
                        src={menu.imageUrl}
                        alt={menu.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#161615] truncate">
                          {menu.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(menu.id)}
                          className="text-[#8A857D] hover:text-red-700 p-1 transition-colors"
                          aria-label={`Hapus ${menu.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#6B6760] mt-0.5 font-mono-tabular">
                        {formatRupiah(menu.price)} / {menu.unit}
                      </p>
                      <div className="flex items-center justify-between mt-3">
                        <div className="inline-flex items-center border border-[#DCD7CE] rounded-lg bg-white">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(menu.id, qty - 1)}
                            className="w-8 h-8 flex items-center justify-center text-[#161615] hover:bg-[#F3F1ED] transition-colors rounded-l-lg"
                            aria-label="Kurangi jumlah"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-9 text-center text-xs font-semibold font-mono-tabular">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={stockLimitReached}
                            onClick={() => onUpdateQty(menu.id, qty + 1)}
                            className="w-8 h-8 flex items-center justify-center text-[#161615] hover:bg-[#F3F1ED] disabled:opacity-35 transition-colors rounded-r-lg"
                            aria-label="Tambah jumlah"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold text-[#161615] font-mono-tabular">
                          {formatRupiah(menu.price * qty)}
                        </span>
                      </div>
                      {stockLimitReached && (
                        <p className="text-[11px] text-amber-700 mt-1.5">
                          Maksimal stok tersedia ({menu.stock} {menu.unit})
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-5">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              {!currentUser ? (
                <div className="p-4 rounded-lg bg-white border border-[#DCD7CE] space-y-2.5">
                  <p className="text-xs font-semibold text-[#161615]">
                    Masuk Akun Google untuk Menyimpan Pesanan
                  </p>
                  <p className="text-[11px] text-[#6B6760] leading-relaxed">
                    Riwayat pesanan dan status pembayaran Anda tersimpan aman dan dapat dipantau dari perangkat mana saja.
                  </p>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleBuyerGoogleSignIn}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#161615] text-white text-xs font-semibold hover:bg-[#2C2C2A] disabled:opacity-50 transition-colors"
                  >
                    {signingIn ? 'Membuka Google...' : 'Masuk dengan Google'}
                  </button>
                </div>
              ) : (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#114B36]/5 border border-[#114B36]/20 text-xs text-[#114B36]">
                  Masuk sebagai <strong>{currentUser.email}</strong>
                </div>
              )}

              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-[#4A4742]">Nama Pemesan</span>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Contoh: Raka Pratama"
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#DCD7CE] text-sm text-[#161615] focus:outline-none focus:border-[#114B36]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#4A4742]">Nomor WhatsApp</span>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#DCD7CE] text-sm text-[#161615] focus:outline-none focus:border-[#114B36]"
                  />
                </label>
              </div>

              <div>
                <span className="text-xs font-medium text-[#4A4742] block mb-1.5">
                  Metode Pengambilan
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EFECE6] rounded-lg">
                  {(['Makan di Tempat', 'Ambil Sendiri', 'Kirim Kurir'] as OrderType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setOrderType(type)}
                      className={`px-2 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate ${
                        orderType === type
                          ? 'bg-white text-[#161615] shadow-xs'
                          : 'text-[#6B6760] hover:text-[#161615]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-[#4A4742]">
                  {orderType === 'Makan di Tempat'
                    ? 'Nomor Meja'
                    : orderType === 'Kirim Kurir'
                    ? 'Alamat Pengantaran Lengkap'
                    : 'Jam Pengambilan (Opsional)'}
                </span>
                <input
                  type="text"
                  value={tableOrAddress}
                  onChange={(e) => setTableOrAddress(e.target.value)}
                  placeholder={
                    orderType === 'Makan di Tempat'
                      ? 'Contoh: Meja 07'
                      : orderType === 'Kirim Kurir'
                      ? 'Jl. Kemang Raya No. 12'
                      : 'Contoh: 15 menit lagi'
                  }
                  className="mt-1 w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#DCD7CE] text-sm text-[#161615] focus:outline-none focus:border-[#114B36]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#4A4742]">Catatan Dapur (Opsional)</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Kurangi es, tanpa bawang"
                  className="mt-1 w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#DCD7CE] text-sm text-[#161615] focus:outline-none focus:border-[#114B36]"
                />
              </label>

              <div>
                <span className="text-xs font-medium text-[#4A4742] block mb-2">
                  Metode Pembayaran Toko
                </span>
                <div className="space-y-2">
                  {visiblePaymentOptions.map((opt) => {
                    const Icon = opt.icon;
                    const configured = isMethodConfigured(opt.id, storeSettings);
                    const active = paymentMethod === opt.id && configured;
                    const desc = getMethodDescription(opt.id, storeSettings);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!configured}
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`w-full flex items-center gap-3 p-3 rounded-lg border text-left transition-colors ${
                          !configured
                            ? 'bg-[#F3F1ED] border-[#E6E2DC] opacity-60 cursor-not-allowed'
                            : active
                            ? 'bg-white border-[#114B36] ring-1 ring-[#114B36]'
                            : 'bg-white border-[#E6E2DC] hover:border-[#C9C3B8]'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
                            active ? 'bg-[#114B36] text-white' : 'bg-[#F3F1ED] text-[#4A4742]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#161615]">{opt.label}</p>
                          <p className="text-xs text-[#6B6760] truncate">{desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer Totals & CTA */}
        {resolvedCart.length > 0 && (
          <div className="border-t border-[#E6E2DC] bg-white px-6 py-5 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6B6760]">
                <span>Subtotal</span>
                <span className="font-mono-tabular">{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#6B6760]">
                <span>Biaya Layanan ({storeSettings.serviceFeePercent}%)</span>
                <span className="font-mono-tabular">{formatRupiah(serviceFee)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#161615] pt-2 border-t border-[#F0ECE6]">
                <span>Total Tagihan</span>
                <span className="font-mono-tabular">{formatRupiah(total)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                disabled={!storeSettings.isOpen}
                onClick={() => setStep('checkout')}
                className="w-full py-3 px-5 rounded-lg bg-[#114B36] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#0D3B2A] disabled:opacity-50 transition-colors"
              >
                <span>{storeSettings.isOpen ? 'Lanjut ke Pembayaran' : 'Toko Sedang Tutup'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 rounded-lg border border-[#DCD7CE] text-sm font-medium text-[#161615] hover:bg-[#F3F1ED] transition-colors whitespace-nowrap"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !storeSettings.isOpen || !currentUser}
                  className="flex-1 py-3 px-5 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Memproses Pesanan...' : `Buat Pesanan · ${formatRupiah(total)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
