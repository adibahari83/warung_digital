import { useMemo, useState } from 'react';
import { ShoppingBag, Search, Plus, Minus, X, ArrowRight } from 'lucide-react';
import type { MenuCategory, MenuItem, StoreSettings } from '../types';
import type { CartEntry } from './CartCheckoutDrawer';
import { formatRupiah } from '../utils/format';
import { MenuImage } from './MenuImage';
import { PWAInstallButton } from './PWAInstallButton';

interface StorefrontViewProps {
  menuItems: MenuItem[];
  storeSettings: StoreSettings;
  cart: CartEntry[];
  onAddToCart: (menuId: string, qty?: number) => void;
  onUpdateQty: (menuId: string, qty: number) => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  myOrdersCount: number;
  isLoading: boolean;
}

const CATEGORIES: Array<'Semua' | MenuCategory> = [
  'Semua',
  'Makanan Utama',
  'Kopi & Minuman',
  'Pastry & Camilan',
  'Kemasan / Pantry',
];

export function StorefrontView({
  menuItems,
  storeSettings,
  cart,
  onAddToCart,
  onUpdateQty,
  onOpenCart,
  onOpenOrders,
  myOrdersCount,
  isLoading,
}: StorefrontViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | MenuCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<MenuItem | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  const totalCartItems = cart.reduce((sum, item) => sum + item.qty, 0);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchCategory = selectedCategory === 'Semua' || item.category === selectedCategory;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const getCartQty = (menuId: string) => cart.find((c) => c.menuId === menuId)?.qty || 0;

  const openDetailModal = (item: MenuItem) => {
    setSelectedProduct(item);
    setDetailQty(1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#161615]">
      {/* Top Bar Contract: Zone 1 (1-line Brand) — Zone 2 (4 single-line links) — Zone 3 (1 primary CTA) */}
      <header className="sticky top-0 z-30 bg-[#FAF9F7]/95 backdrop-blur-xs border-b border-[#E6E2DC]">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-semibold tracking-tight text-[#161615] whitespace-nowrap shrink-0"
          >
            {storeSettings.storeName}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A4742]">
            <a
              href="#top"
              className="hover:text-[#161615] transition-colors whitespace-nowrap shrink-0"
            >
              Beranda
            </a>
            <a
              href="#menu"
              className="hover:text-[#161615] transition-colors whitespace-nowrap shrink-0"
            >
              Menu
            </a>
            <a
              href="#tentang"
              className="hover:text-[#161615] transition-colors whitespace-nowrap shrink-0"
            >
              Cerita Dapur
            </a>
            <button
              type="button"
              onClick={onOpenOrders}
              className="hover:text-[#161615] transition-colors whitespace-nowrap shrink-0"
            >
              Pesanan Saya{myOrdersCount > 0 ? ` (${myOrdersCount})` : ''}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className="px-4 py-2 rounded-lg bg-[#114B36] text-white text-sm font-medium hover:bg-[#0D3B2A] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">Keranjang ({totalCartItems})</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-[1200px] mx-auto px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <p className="text-xs font-medium text-[#6B6760] tracking-wide">
                  {storeSettings.isOpen ? 'Buka Hari Ini · 08.00 – 22.00 WIB' : 'Tutup Sementara'}
                </p>
                <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.1] font-semibold text-[#161615] mt-4 text-balance">
                  Sajian hangat dari dapur harian, siap dipesan dalam hitungan detik.
                </h1>
                <p className="mt-5 text-base text-[#4A4742] leading-relaxed max-w-xl">
                  {storeSettings.subtitle}. Pilih menu favorit Anda, bayar langsung lewat QRIS, Transfer Bank, atau E-Wallet, dan pantau pesanan secara real-time.
                </p>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a
                  href="#menu"
                  className="px-6 py-3 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Jelajahi Menu</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="px-5 py-3 rounded-lg border border-[#DCD7CE] bg-white text-sm font-medium text-[#161615] hover:bg-[#F3F1ED] transition-colors whitespace-nowrap shrink-0"
                >
                  Lacak Pesanan Saya
                </button>
                <PWAInstallButton variant="hero" storeName={storeSettings.storeName} />
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-xl overflow-hidden bg-[#EFECE6] border border-[#E6E2DC] h-72 sm:h-96 lg:h-full min-h-[340px]">
                <MenuImage
                  src="/src/assets/images/hero_culinary_table_1796702537165.jpg"
                  alt="Meja saji Kala Rasa dengan hidangan hangat dan kopi seduh dingin"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-column unboxed strip below hero split */}
          <div className="mt-12 pt-8 border-t border-[#E6E2DC] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-sm font-semibold text-[#161615]">Stok Sinkron Langsung</p>
              <p className="text-xs text-[#6B6760] mt-1">Ketersediaan porsi terhubung langsung dengan dapur.</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#161615]">Pembayaran Terintegrasi</p>
              <p className="text-xs text-[#6B6760] mt-1">QRIS instan, Transfer Bank, E-Wallet, atau Tunai.</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#161615]">Unggah Menu Mandiri</p>
              <p className="text-xs text-[#6B6760] mt-1">Pemilik toko dapat memperbarui foto &amp; harga kapan saja.</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#161615]">Pelacakan Real-Time</p>
              <p className="text-xs text-[#6B6760] mt-1">Pantau status pesanan dari diterima hingga siap saji.</p>
            </div>
          </div>
        </section>

        {/* Menu Catalog Grid */}
        <section id="menu" className="max-w-[1200px] mx-auto px-6 py-12 border-t border-[#E6E2DC]">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#161615]">
                Pilihan Dapur Hari Ini
              </h2>
              <p className="text-sm text-[#6B6760] mt-1">
                Klik foto menu untuk melihat detail hidangan atau langsung tambahkan ke keranjang.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8A857D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari hidangan atau minuman..."
                  className="w-full sm:w-64 pl-9 pr-4 py-2 rounded-lg bg-white border border-[#DCD7CE] text-sm text-[#161615] focus:outline-none focus:border-[#114B36]"
                />
              </div>
            </div>
          </div>

          {/* Interactive Category Filter Tabs */}
          <div className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-2">
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#161615] text-white'
                      : 'bg-[#F0ECE6] text-[#4A4742] hover:bg-[#E6E0D6] hover:text-[#161615]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {/* Grid */}
          {isLoading ? (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="bg-white rounded-xl border border-[#E6E2DC] overflow-hidden animate-pulse">
                  <div className="aspect-[4/3] bg-[#EFECE6]" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-24 bg-[#EFECE6] rounded" />
                    <div className="h-5 w-48 bg-[#EFECE6] rounded" />
                    <div className="h-4 w-full bg-[#EFECE6] rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredMenu.length === 0 ? (
            <div className="mt-10 py-16 px-6 text-center bg-white rounded-xl border border-[#E6E2DC]">
              <p className="font-display text-lg text-[#161615]">
                {menuItems.length === 0 ? 'Katalog menu belum disiapkan' : 'Menu tidak ditemukan'}
              </p>
              <p className="text-sm text-[#6B6760] mt-1 max-w-md mx-auto">
                {menuItems.length === 0
                  ? 'Pemilik toko perlu masuk satu kali ke halaman Admin untuk menyiapkan daftar menu awal secara otomatis.'
                  : 'Coba ubah kata kunci pencarian atau pilih kategori lain.'}
              </p>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredMenu.map((item) => {
                const qtyInCart = getCartQty(item.id);
                const soldOut = !item.isAvailable || item.stock <= 0;
                const canIncrement = qtyInCart < item.stock && !soldOut;

                return (
                  <article
                    key={item.id}
                    className="group bg-white rounded-xl border border-[#E6E2DC] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => openDetailModal(item)}
                      className="block aspect-[4/3] w-full overflow-hidden bg-[#F3F1ED] text-left focus:outline-none"
                    >
                      <MenuImage
                        src={item.imageUrl}
                        alt={item.name}
                        className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                          soldOut ? 'grayscale opacity-65' : ''
                        }`}
                      />
                    </button>

                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        {/* Clean unboxed metadata with typographic separator */}
                        <div className="flex items-center gap-2 text-xs text-[#6B6760]">
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-medium tabular-nums ${
                              soldOut
                                ? 'text-red-700'
                                : item.stock <= 5
                                ? 'text-amber-700'
                                : 'text-[#6B6760]'
                            }`}
                          >
                            {soldOut
                              ? 'Stok Habis'
                              : `Tersisa ${item.stock} ${item.unit}`}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => openDetailModal(item)}
                          className="mt-2 text-left block w-full"
                        >
                          <h3 className="text-base font-semibold text-[#161615] group-hover:text-[#114B36] transition-colors">
                            {item.name}
                          </h3>
                        </button>

                        <p className="mt-1.5 text-sm text-[#6B6760] line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#F0ECE6] flex items-center justify-between gap-3">
                        <span className="text-base font-semibold text-[#161615] font-mono-tabular">
                          {formatRupiah(item.price)}
                        </span>

                        {qtyInCart > 0 ? (
                          <div className="inline-flex items-center border border-[#114B36] rounded-lg bg-white">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, qtyInCart - 1)}
                              className="w-8 h-9 flex items-center justify-center text-[#114B36] hover:bg-[#114B36]/10 transition-colors rounded-l-lg"
                              aria-label={`Kurangi ${item.name}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-semibold font-mono-tabular text-[#161615]">
                              {qtyInCart}
                            </span>
                            <button
                              type="button"
                              disabled={!canIncrement}
                              onClick={() => onUpdateQty(item.id, qtyInCart + 1)}
                              className="w-8 h-9 flex items-center justify-center text-[#114B36] hover:bg-[#114B36]/10 disabled:opacity-35 transition-colors rounded-r-lg"
                              aria-label={`Tambah ${item.name}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={soldOut || !storeSettings.isOpen}
                            onClick={() => onAddToCart(item.id, 1)}
                            className="px-4 py-2 rounded-lg bg-[#114B36] text-white text-xs font-semibold hover:bg-[#0D3B2A] disabled:bg-[#E6E2DC] disabled:text-[#8A857D] transition-colors whitespace-nowrap shrink-0"
                          >
                            {soldOut ? 'Habis' : 'Tambah'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Culinary Craft & Direct Order Story Section */}
        <section id="tentang" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-[#E6E2DC]">
          <div className="bg-white rounded-xl border border-[#E6E2DC] p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8">
              <p className="text-xs font-medium text-[#6B6760]">
                Dari Dapur Harian Langsung ke Meja Anda
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#161615] mt-2 text-balance">
                Dimasak segar setiap pagi dengan bahan pilihan dan ketersediaan porsi yang terjaga.
              </h2>
              <p className="text-sm text-[#4A4742] mt-3 leading-relaxed max-w-2xl">
                Setiap pesanan langsung diteruskan ke dapur dan kasir kami. Selesaikan pembayaran lewat QRIS, Transfer Bank, atau E-Wallet, lalu pantau status penyajian hidangan Anda secara langsung.
              </p>
            </div>
            <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
              <a
                href="#menu"
                className="px-5 py-3 rounded-lg bg-[#161615] text-white text-sm font-semibold hover:bg-[#2C2C2A] transition-colors whitespace-nowrap text-center"
              >
                Pesan Sekarang
              </a>
              <button
                type="button"
                onClick={onOpenOrders}
                className="px-5 py-3 rounded-lg border border-[#DCD7CE] text-sm font-medium text-[#161615] hover:bg-[#FAF9F7] transition-colors whitespace-nowrap"
              >
                Lacak Pesanan Saya
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Compact Action Bar (under 15% height cap) */}
      <div className="md:hidden sticky bottom-0 z-20 bg-white/95 backdrop-blur-xs border-t border-[#E6E2DC] px-4 py-2.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenOrders}
          className="px-3.5 py-2 rounded-lg border border-[#DCD7CE] text-xs font-medium text-[#161615] whitespace-nowrap"
        >
          Pesanan ({myOrdersCount})
        </button>
        <button
          type="button"
          onClick={onOpenCart}
          className="flex-1 py-2 px-4 rounded-lg bg-[#114B36] text-white text-xs font-semibold whitespace-nowrap tabular-nums text-center"
        >
          Keranjang ({totalCartItems})
        </button>
      </div>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E6E2DC] bg-[#FAF9F7]">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B6760]">
          <p>© 2026 {storeSettings.storeName}. Semua harga dalam Rupiah.</p>
          <div className="flex items-center gap-6">
            <a href="#menu" className="hover:text-[#161615]">Katalog Menu</a>
            <button type="button" onClick={onOpenOrders} className="hover:text-[#161615]">
              Lacak Pesanan
            </button>
            <PWAInstallButton variant="footer" storeName={storeSettings.storeName} />
          </div>
        </div>
      </footer>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct.name}
        >
          <div className="absolute inset-0" onClick={() => setSelectedProduct(null)} />
          <div className="relative z-10 w-full max-w-2xl bg-white rounded-xl border border-[#E6E2DC] overflow-hidden grid grid-cols-1 md:grid-cols-2">
            <div className="aspect-[4/3] md:aspect-auto md:h-full bg-[#F3F1ED]">
              <MenuImage
                src={selectedProduct.imageUrl}
                alt={selectedProduct.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs text-[#6B6760]">
                    {selectedProduct.category} · Tersisa {selectedProduct.stock} {selectedProduct.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(null)}
                    className="p-1.5 rounded-lg text-[#6B6760] hover:text-[#161615] hover:bg-[#F3F1ED]"
                    aria-label="Tutup detail"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <h3 className="font-display text-2xl font-semibold text-[#161615] mt-2">
                  {selectedProduct.name}
                </h3>
                <p className="text-lg font-semibold text-[#114B36] font-mono-tabular mt-2">
                  {formatRupiah(selectedProduct.price)}
                </p>
                <p className="text-sm text-[#4A4742] leading-relaxed mt-4">
                  {selectedProduct.description}
                </p>
              </div>

              <div className="mt-8 pt-4 border-t border-[#F0ECE6] space-y-3">
                {selectedProduct.isAvailable && selectedProduct.stock > 0 ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#6B6760]">Jumlah</span>
                      <div className="inline-flex items-center border border-[#DCD7CE] rounded-lg">
                        <button
                          type="button"
                          onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                          className="w-9 h-9 flex items-center justify-center hover:bg-[#F3F1ED]"
                          aria-label="Kurangi"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-10 text-center text-sm font-semibold font-mono-tabular">
                          {detailQty}
                        </span>
                        <button
                          type="button"
                          disabled={detailQty + getCartQty(selectedProduct.id) >= selectedProduct.stock}
                          onClick={() => setDetailQty((q) => q + 1)}
                          className="w-9 h-9 flex items-center justify-center hover:bg-[#F3F1ED] disabled:opacity-35"
                          aria-label="Tambah"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        !storeSettings.isOpen ||
                        detailQty + getCartQty(selectedProduct.id) > selectedProduct.stock
                      }
                      onClick={() => {
                        onAddToCart(selectedProduct.id, detailQty);
                        setSelectedProduct(null);
                      }}
                      className="w-full py-3 px-4 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 transition-colors"
                    >
                      Tambah ke Keranjang · {formatRupiah(selectedProduct.price * detailQty)}
                    </button>
                  </>
                ) : (
                  <p className="text-sm font-medium text-red-700 text-center py-2">
                    Menu ini sedang habis atau tidak tersedia.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
