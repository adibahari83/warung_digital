import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Image as ImageIcon } from 'lucide-react';
import type { MenuCategory, MenuItem } from '../types';
import { compressImageFile } from '../utils/format';
import { MenuImage } from './MenuImage';

interface MenuFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingItem: MenuItem | null;
  onUploadImage: (dataUrl: string, filename: string) => Promise<string>;
  onSaveMenu: (payload: Partial<MenuItem>, editingId?: string) => Promise<void>;
}

const CATEGORIES: MenuCategory[] = [
  'Makanan Utama',
  'Kopi & Minuman',
  'Pastry & Camilan',
  'Kemasan / Pantry',
];

export function MenuFormModal({
  isOpen,
  onClose,
  editingItem,
  onUploadImage,
  onSaveMenu,
}: MenuFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MenuCategory>('Makanan Utama');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('15');
  const [unit, setUnit] = useState('porsi');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [featured, setFeatured] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setPrice(String(editingItem.price));
      setStock(String(editingItem.stock));
      setUnit(editingItem.unit);
      setDescription(editingItem.description);
      setImageUrl(editingItem.imageUrl);
      setIsAvailable(editingItem.isAvailable);
      setFeatured(editingItem.featured);
    } else {
      setName('');
      setCategory('Makanan Utama');
      setPrice('');
      setStock('15');
      setUnit('porsi');
      setDescription('');
      setImageUrl('');
      setIsAvailable(true);
      setFeatured(false);
    }
  }, [isOpen, editingItem]);

  if (!isOpen) return null;

  const processFile = async (file: File) => {
    setFormError(null);
    if (!file.type.startsWith('image/')) {
      setFormError('Pilih file gambar (JPG, PNG, atau WEBP).');
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressImageFile(file);
      const uploadedUrl = await onUploadImage(compressed, file.name);
      setImageUrl(uploadedUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedPrice = Number(price);
    const parsedStock = Number(stock);
    if (!name.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Nama menu dan harga jual yang valid wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await onSaveMenu(
        {
          name: name.trim(),
          category,
          price: Math.round(parsedPrice),
          stock: Math.max(0, Math.floor(Number.isFinite(parsedStock) ? parsedStock : 0)),
          unit: unit.trim() || 'porsi',
          description: description.trim() || 'Hidangan pilihan dapur harian.',
          imageUrl: imageUrl.trim(),
          isAvailable,
          featured,
        },
        editingItem?.id
      );
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan menu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? 'Edit Menu' : 'Tambah Menu Baru'}
    >
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-xl border border-neutral-200 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">
              {editingItem ? `Edit Menu · ${editingItem.name}` : 'Tambah Menu & Unggah Foto'}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Perubahan menu dan foto langsung tersinkron ke etalase pembeli.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100"
            aria-label="Tutup form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {formError}
            </div>
          )}

          {/* Photo Upload Area */}
          <div>
            <span className="text-xs font-medium text-neutral-700 block mb-2">
              Foto Menu (Simpan Otomatis ke Server)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
              <div className="sm:col-span-5 aspect-[4/3] rounded-lg overflow-hidden border border-neutral-200 bg-neutral-50">
                {imageUrl ? (
                  <MenuImage
                    src={imageUrl}
                    alt={name || 'Pratinjau Menu'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 p-4 text-center">
                    <ImageIcon className="w-7 h-7 mb-1.5" strokeWidth={1.5} />
                    <span className="text-xs">Belum ada foto dipilih</span>
                  </div>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`sm:col-span-7 rounded-lg border-2 border-dashed p-4 flex flex-col items-center justify-center text-center transition-colors ${
                  dragActive
                    ? 'border-[#114B36] bg-[#114B36]/5'
                    : 'border-neutral-300 bg-neutral-50/70'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload className="w-5 h-5 text-neutral-500 mb-2" />
                <p className="text-xs font-medium text-neutral-800">
                  {uploading
                    ? 'Mengunggah & mengompres foto...'
                    : 'Seret foto ke sini atau pilih dari perangkat'}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  JPG, PNG, WEBP · Rasio 4:3 disarankan
                </p>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 px-3.5 py-1.5 rounded-lg bg-white border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
                >
                  {uploading ? 'Mengunggah...' : 'Pilih File Foto'}
                </button>
              </div>
            </div>

            <label className="block mt-3">
              <span className="text-[11px] text-neutral-500">Atau tempel URL foto langsung (opsional)</span>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/uploads/... atau https://..."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-tabular text-neutral-800 focus:outline-none focus:border-[#114B36]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-neutral-700">Nama Menu</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Es Kopi Susu Aren"
                className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-neutral-700">Kategori</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MenuCategory)}
                className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 bg-white focus:outline-none focus:border-[#114B36]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-neutral-700">Harga Jual (Rp)</span>
              <input
                type="number"
                required
                min={500}
                step={500}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="45000"
                className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-tabular text-neutral-900 focus:outline-none focus:border-[#114B36]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-neutral-700">Jumlah Stok</span>
              <input
                type="number"
                required
                min={0}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-tabular text-neutral-900 focus:outline-none focus:border-[#114B36]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-neutral-700">Satuan</span>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="porsi / gelas / pcs"
                className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-neutral-700">Deskripsi Singkat</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan komposisi utama atau cita rasa hidangan..."
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="w-4 h-4 accent-[#114B36] rounded"
              />
              <span>Tersedia untuk dipesan</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sm text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="w-4 h-4 accent-[#114B36] rounded"
              />
              <span>Tandai menu unggulan</span>
            </label>
          </div>

          <div className="pt-4 border-t border-neutral-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-neutral-300 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-5 py-2.5 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Terbitkan Menu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
