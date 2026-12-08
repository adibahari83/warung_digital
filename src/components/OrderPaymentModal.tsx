import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  CheckCircle2,
  Copy,
  Check,
  Clock,
  ChefHat,
  PackageCheck,
  QrCode,
  Building2,
  Wallet,
  Banknote,
  RefreshCw,
} from 'lucide-react';
import type { Order, PaymentMethod, StoreSettings } from '../types';
import { formatDateTime, formatRupiah, playChime } from '../utils/format';
import { useResolvedImageUrl } from '../utils/mediaResolver';

interface OrderPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  activeOrderId: string | null;
  onSelectOrder: (orderId: string) => void;
  storeSettings: StoreSettings;
  currentUser?: {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified: boolean;
  } | null;
  onSignInBuyer?: () => Promise<void>;
  onChangePaymentMethod: (
    orderId: string,
    paymentReference: string,
    paymentMethod: PaymentMethod
  ) => Promise<Order>;
}

const PROGRESS_STEPS: Array<{ key: Order['orderStatus']; label: string }> = [
  { key: 'Pesanan Baru', label: 'Diterima' },
  { key: 'Diproses', label: 'Dimasak' },
  { key: 'Siap Diambil', label: 'Siap' },
  { key: 'Selesai', label: 'Selesai' },
];

const PAYMENT_METHODS: Array<{ id: PaymentMethod; label: string; icon: typeof QrCode }> = [
  { id: 'QRIS', label: 'QRIS Instan', icon: QrCode },
  { id: 'Virtual Account', label: 'Transfer Bank', icon: Building2 },
  { id: 'E-Wallet', label: 'E-Wallet', icon: Wallet },
  { id: 'Tunai / Kasir', label: 'Tunai / Kasir', icon: Banknote },
];

function isMethodConfigured(method: PaymentMethod, settings: StoreSettings): boolean {
  if (method === 'QRIS') return Boolean(settings.qrisImageUrl?.trim());
  if (method === 'Virtual Account') return Boolean(settings.bankAccountNumber?.trim());
  if (method === 'E-Wallet') return Boolean(settings.ewalletNumber?.trim());
  return true;
}

export function OrderPaymentModal({
  isOpen,
  onClose,
  orders,
  activeOrderId,
  onSelectOrder,
  storeSettings,
  currentUser,
  onSignInBuyer,
  onChangePaymentMethod,
}: OrderPaymentModalProps) {
  const [copied, setCopied] = useState(false);
  const [qrisImgError, setQrisImgError] = useState(false);
  const [editingMethod, setEditingMethod] = useState(false);
  const [switchingMethod, setSwitchingMethod] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const prevPaymentStatusRef = useRef<string | null>(null);
  const resolvedQrisImageUrl = useResolvedImageUrl(storeSettings.qrisImageUrl);

  useEffect(() => {
    setQrisImgError(false);
  }, [resolvedQrisImageUrl]);

  useEffect(() => {
    setEditingMethod(false);
    setSwitchError(null);
  }, [activeOrderId, isOpen]);

  const activeOrder = useMemo(() => {
    if (orders.length === 0) return null;
    return orders.find((o) => o.id === activeOrderId) || orders[0];
  }, [orders, activeOrderId]);

  useEffect(() => {
    if (!activeOrder) {
      prevPaymentStatusRef.current = null;
      return;
    }
    if (
      prevPaymentStatusRef.current === 'Menunggu Pembayaran' &&
      activeOrder.paymentStatus === 'Lunas'
    ) {
      playChime('success');
    }
    prevPaymentStatusRef.current = activeOrder.paymentStatus;
  }, [activeOrder]);

  if (!isOpen) return null;

  const enabledMethods: PaymentMethod[] =
    storeSettings.enabledPaymentMethods && storeSettings.enabledPaymentMethods.length > 0
      ? storeSettings.enabledPaymentMethods
      : ['QRIS', 'Virtual Account', 'E-Wallet', 'Tunai / Kasir'];

  const handleSwitchMethod = async (nextMethod: PaymentMethod) => {
    if (!activeOrder) return;
    if (nextMethod === activeOrder.paymentMethod) {
      setEditingMethod(false);
      return;
    }
    setSwitchError(null);
    setSwitchingMethod(true);
    try {
      await onChangePaymentMethod(activeOrder.id, activeOrder.paymentReference, nextMethod);
      setEditingMethod(false);
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : 'Gagal mengubah metode pembayaran.');
    } finally {
      setSwitchingMethod(false);
    }
  };

  const handleCopyVa = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const stepIndex = activeOrder
    ? PROGRESS_STEPS.findIndex((s) => s.key === activeOrder.orderStatus)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45" role="dialog" aria-modal="true" aria-label="Status Pembayaran & Pesanan">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-[#FAF9F7] rounded-xl border border-[#E6E2DC] overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-[#E6E2DC]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#161615]">
              Pelacakan &amp; Pembayaran Pesanan
            </h2>
            <p className="text-xs text-[#6B6760] mt-0.5">
              Status diperbarui otomatis secara real-time dari dapur &amp; kasir
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#6B6760] hover:text-[#161615] hover:bg-[#F3F1ED] transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {orders.length === 0 || !activeOrder ? (
            <div className="text-center py-12 space-y-3">
              <p className="font-display text-lg text-[#161615]">
                {currentUser ? 'Belum ada pesanan aktif' : 'Lihat Riwayat Pesanan Anda'}
              </p>
              <p className="text-sm text-[#6B6760] max-w-sm mx-auto">
                {currentUser
                  ? 'Pesanan yang baru Anda buat akan tampil di sini beserta kode pembayaran dan progres dapur.'
                  : 'Masuk dengan akun Google untuk memuat status pembayaran dan riwayat pesanan Anda secara real-time.'}
              </p>
              {!currentUser && onSignInBuyer && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={async () => {
                    setSigningIn(true);
                    try {
                      await onSignInBuyer();
                    } finally {
                      setSigningIn(false);
                    }
                  }}
                  className="mt-2 px-5 py-2.5 rounded-lg bg-[#114B36] text-white text-xs font-semibold hover:bg-[#0D3B2A] disabled:opacity-50"
                >
                  {signingIn ? 'Membuka Google...' : 'Masuk dengan Google'}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Recent Order Switcher if multiple */}
              {orders.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {orders.slice(0, 6).map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => onSelectOrder(ord.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors font-mono-tabular ${
                        ord.id === activeOrder.id
                          ? 'bg-[#161615] text-white border-[#161615]'
                          : 'bg-white text-[#4A4742] border-[#E6E2DC] hover:border-[#C9C3B8]'
                      }`}
                    >
                      #{ord.orderNumber} · {ord.paymentStatus === 'Lunas' ? 'Lunas' : 'Menunggu'}
                    </button>
                  ))}
                </div>
              )}

              {/* Order Summary Banner */}
              <div className="bg-white rounded-xl border border-[#E6E2DC] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#6B6760]">
                      <span className="font-mono-tabular font-semibold text-[#161615]">
                        #{activeOrder.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(activeOrder.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeOrder.orderType} ({activeOrder.tableOrAddress})</span>
                    </div>
                    <h3 className="text-lg font-semibold text-[#161615] mt-1">
                      {activeOrder.customerName}
                    </h3>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-[#6B6760]">Total Tagihan</p>
                    <p className="text-xl font-bold text-[#161615] font-mono-tabular">
                      {formatRupiah(activeOrder.total)}
                    </p>
                    <p
                      className={`text-xs font-semibold mt-0.5 ${
                        activeOrder.paymentStatus === 'Lunas'
                          ? 'text-[#114B36]'
                          : activeOrder.paymentStatus === 'Dibatalkan'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {activeOrder.paymentStatus} · {activeOrder.paymentMethod}
                    </p>
                  </div>
                </div>

                {/* Live Kitchen Progress Bar */}
                {activeOrder.orderStatus === 'Dibatalkan' ? (
                  <div className="mt-5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                    Pesanan ini telah dibatalkan. Stok menu telah dikembalikan secara otomatis.
                  </div>
                ) : (
                  <div className="mt-5 pt-5 border-t border-[#F0ECE6]">
                    <div className="grid grid-cols-4 gap-2">
                      {PROGRESS_STEPS.map((st, idx) => {
                        const reached = stepIndex >= idx;
                        return (
                          <div key={st.key} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                reached ? 'bg-[#114B36]' : 'bg-[#E6E2DC]'
                              }`}
                            />
                            <p
                              className={`text-xs font-medium ${
                                reached ? 'text-[#161615]' : 'text-[#8A857D]'
                              }`}
                            >
                              {st.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Integrated Payment Gateway Panel */}
              {activeOrder.paymentStatus === 'Menunggu Pembayaran' && activeOrder.orderStatus !== 'Dibatalkan' && (
                <div className="bg-white rounded-xl border border-[#E6E2DC] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0ECE6] pb-3">
                    <div>
                      <h4 className="text-sm font-semibold text-[#161615]">
                        Pembayaran {activeOrder.paymentMethod}
                      </h4>
                      <p className="text-xs text-[#6B6760] font-mono-tabular">
                        Ref: {activeOrder.paymentReference}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-xs text-amber-700 font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Menunggu Konfirmasi Admin</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSwitchError(null);
                          setEditingMethod((v) => !v);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DCD7CE] bg-[#FAF9F7] text-xs font-medium text-[#161615] hover:bg-[#EFECE6] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{editingMethod ? 'Tutup' : 'Ubah Metode'}</span>
                      </button>
                    </div>
                  </div>

                  {switchError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      {switchError}
                    </div>
                  )}

                  {editingMethod && (
                    <div className="p-4 rounded-lg bg-[#FAF9F7] border border-[#E6E2DC] space-y-2.5">
                      <p className="text-xs font-medium text-[#4A4742]">
                        Salah pilih metode? Pilih metode pembayaran baru di bawah ini:
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {PAYMENT_METHODS.filter((opt) => enabledMethods.includes(opt.id)).map((opt) => {
                          const Icon = opt.icon;
                          const isCurrent = activeOrder.paymentMethod === opt.id;
                          const configured = isMethodConfigured(opt.id, storeSettings);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={switchingMethod || !configured}
                              onClick={() => handleSwitchMethod(opt.id)}
                              className={`p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors disabled:opacity-45 ${
                                isCurrent
                                  ? 'bg-[#114B36] text-white border-[#114B36]'
                                  : 'bg-white text-[#161615] border-[#DCD7CE] hover:border-[#114B36]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {configured ? opt.label : `${opt.label} (Kosong)`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeOrder.paymentMethod === 'QRIS' && (
                    resolvedQrisImageUrl && !qrisImgError ? (
                      <div className="flex flex-col sm:flex-row items-center gap-6">
                        <div className="p-4 bg-white border border-[#E6E2DC] rounded-xl shrink-0">
                          <img
                            src={resolvedQrisImageUrl}
                            alt={`Kode QRIS ${storeSettings.qrisMerchantName}`}
                            referrerPolicy="no-referrer"
                            onError={() => setQrisImgError(true)}
                            className="w-44 h-44 object-contain bg-white rounded"
                          />
                          <p className="text-[11px] font-mono-tabular text-center text-[#6B6760] mt-2">
                            {storeSettings.qrisMerchantName}
                          </p>
                        </div>
                        <div className="flex-1 space-y-3 text-sm">
                          <p className="text-[#4A4742] leading-relaxed">
                            Pindai kode QRIS di samping menggunakan aplikasi perbankan atau dompet digital Anda dengan nominal tepat di bawah ini.
                          </p>
                          <div className="p-3 rounded-lg bg-[#FAF9F7] border border-[#E6E2DC] flex items-center justify-between">
                            <span className="text-xs text-[#6B6760]">Nominal Tepat</span>
                            <span className="text-base font-bold font-mono-tabular text-[#161615]">
                              {formatRupiah(activeOrder.total)}
                            </span>
                          </div>
                          <p className="text-xs text-[#6B6760] leading-relaxed">
                            Setelah transfer berhasil, tunjukkan bukti bayar atau tunggu beberapa saat—status pembayaran akan otomatis berubah menjadi <strong>Lunas</strong> begitu dikonfirmasi oleh admin/kasir.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                        Barcode QRIS belum diunggah oleh admin toko. Klik <strong>Ubah Metode</strong> di atas untuk memilih metode pembayaran lain atau hubungi kasir.
                      </div>
                    )
                  )}

                  {activeOrder.paymentMethod === 'Virtual Account' && (() => {
                    const targetAccount =
                      storeSettings.bankAccountNumber?.trim() ||
                      activeOrder.virtualAccountNumber?.trim() ||
                      '';
                    const targetBank = storeSettings.bankName?.trim() || 'Transfer Bank';
                    const targetHolder = storeSettings.bankAccountHolder?.trim() || '';

                    if (!targetAccount) {
                      return (
                        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                          Nomor rekening bank belum diatur oleh pemilik toko. Klik <strong>Ubah Metode</strong> di atas untuk memilih cara pembayaran lain atau hubungi kasir.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-3">
                        <p className="text-sm text-[#4A4742]">
                          Transfer tepat sebesar{' '}
                          <strong className="font-mono-tabular text-[#161615]">
                            {formatRupiah(activeOrder.total)}
                          </strong>{' '}
                          ke rekening bank toko di bawah ini:
                        </p>
                        <div className="p-4 rounded-lg bg-[#FAF9F7] border border-[#E6E2DC] flex items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-[#114B36]">{targetBank}</p>
                            <p className="text-lg font-bold font-mono-tabular text-[#161615]">
                              {targetAccount}
                            </p>
                            {targetHolder && (
                              <p className="text-xs text-[#6B6760]">a.n. {targetHolder}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyVa(targetAccount)}
                            className="px-3 py-2 rounded-lg border border-[#DCD7CE] bg-white text-xs font-medium text-[#161615] hover:bg-[#F3F1ED] flex items-center gap-1.5 shrink-0"
                          >
                            {copied ? <Check className="w-3.5 h-3.5 text-[#114B36]" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copied ? 'Tersalin' : 'Salin'}</span>
                          </button>
                        </div>
                        <p className="text-xs text-[#6B6760]">
                          Status pesanan akan berubah menjadi <strong>Lunas</strong> secara real-time setelah pembayaran dikonfirmasi oleh admin/kasir.
                        </p>
                      </div>
                    );
                  })()}

                  {activeOrder.paymentMethod === 'E-Wallet' && (() => {
                    const targetNumber = storeSettings.ewalletNumber?.trim() || '';
                    const targetProvider = storeSettings.ewalletProvider?.trim() || 'E-Wallet';
                    const targetHolder = storeSettings.ewalletAccountName?.trim() || '';

                    if (!targetNumber) {
                      return (
                        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                          Nomor E-Wallet toko belum diatur oleh pemilik toko. Klik <strong>Ubah Metode</strong> di atas untuk memilih cara pembayaran lain atau hubungi kasir.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-3">
                        <p className="text-sm text-[#4A4742]">
                          Kirim pembayaran sebesar{' '}
                          <strong className="font-mono-tabular text-[#161615]">
                            {formatRupiah(activeOrder.total)}
                          </strong>{' '}
                          ke akun E-Wallet toko berikut:
                        </p>
                        <div className="p-4 rounded-lg bg-[#FAF9F7] border border-[#E6E2DC] flex items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-[#114B36]">{targetProvider}</p>
                            <p className="text-lg font-bold font-mono-tabular text-[#161615]">
                              {targetNumber}
                            </p>
                            {targetHolder && (
                              <p className="text-xs text-[#6B6760]">a.n. {targetHolder}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyVa(targetNumber)}
                            className="px-3 py-2 rounded-lg border border-[#DCD7CE] bg-white text-xs font-medium text-[#161615] hover:bg-[#F3F1ED] flex items-center gap-1.5 shrink-0"
                          >
                            {copied ? <Check className="w-3.5 h-3.5 text-[#114B36]" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copied ? 'Tersalin' : 'Salin'}</span>
                          </button>
                        </div>
                        <p className="text-xs text-[#6B6760]">
                          Cantumkan catatan/ref{' '}
                          <strong className="font-mono-tabular text-[#161615]">
                            #{activeOrder.orderNumber}
                          </strong>{' '}
                          saat transfer. Status akan otomatis menjadi <strong>Lunas</strong> setelah dikonfirmasi admin.
                        </p>
                      </div>
                    );
                  })()}

                  {activeOrder.paymentMethod === 'Tunai / Kasir' && (
                    <div className="space-y-3">
                      <p className="text-sm text-[#4A4742]">
                        Tunjukkan nomor pesanan <strong className="font-mono-tabular">#{activeOrder.orderNumber}</strong> kepada kasir atau kurir dengan nominal tunai{' '}
                        <strong className="font-mono-tabular">{formatRupiah(activeOrder.total)}</strong>. Status akan otomatis berubah menjadi <strong>Lunas</strong> begitu kasir mengonfirmasi di Dasbor Admin.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Paid confirmation */}
              {activeOrder.paymentStatus === 'Lunas' && (
                <div className="bg-[#114B36]/5 border border-[#114B36]/20 rounded-xl p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#114B36] shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold text-[#114B36]">
                      Pembayaran Lunas Terverifikasi
                    </p>
                    <p className="text-xs text-[#4A4742] mt-0.5">
                      {activeOrder.orderStatus === 'Diproses' && 'Dapur sedang menyiapkan hidangan Anda.'}
                      {activeOrder.orderStatus === 'Siap Diambil' && 'Pesanan Anda sudah siap di meja saji / konter!'}
                      {activeOrder.orderStatus === 'Selesai' && 'Pesanan telah selesai. Terima kasih telah berkunjung.'}
                      {activeOrder.orderStatus === 'Pesanan Baru' && 'Pesanan masuk ke antrean dapur.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Itemized Receipt */}
              <div className="bg-white rounded-xl border border-[#E6E2DC] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-semibold text-[#161615]">Rincian Menu</h4>
                  <span className="text-xs text-[#6B6760] flex items-center gap-1.5">
                    {activeOrder.orderStatus === 'Siap Diambil' ? (
                      <PackageCheck className="w-3.5 h-3.5 text-[#114B36]" />
                    ) : (
                      <ChefHat className="w-3.5 h-3.5 text-[#6B6760]" />
                    )}
                    {activeOrder.orderStatus}
                  </span>
                </div>
                <div className="divide-y divide-[#F0ECE6]">
                  {activeOrder.items.map((item) => (
                    <div key={item.menuId} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="text-[#161615]">
                        <span className="font-mono-tabular font-semibold mr-2">{item.qty}x</span>
                        {item.name}
                      </span>
                      <span className="font-mono-tabular text-[#4A4742]">
                        {formatRupiah(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 pt-3 border-t border-[#E6E2DC] space-y-1 text-xs text-[#6B6760]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono-tabular">{formatRupiah(activeOrder.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Biaya Layanan</span>
                    <span className="font-mono-tabular">{formatRupiah(activeOrder.serviceFee)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-[#161615] pt-1">
                    <span>Total Dibayar</span>
                    <span className="font-mono-tabular">{formatRupiah(activeOrder.total)}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
