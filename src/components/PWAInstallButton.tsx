import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'hero' | 'footer' | 'admin';
  storeName?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  storeName = 'Kala Rasa',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Never show install prompt when already running in standalone app mode
  if (isInstalled) {
    return null;
  }

  // Native Chromium/Android/Desktop WebAPK install prompt
  if (isInstallable) {
    if (variant === 'footer') {
      return (
        <button
          type="button"
          onClick={install}
          className="hover:text-[#161615] font-medium text-[#114B36] inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Pasang Aplikasi</span>
        </button>
      );
    }

    if (variant === 'admin') {
      return (
        <button
          type="button"
          onClick={install}
          className="w-full px-4 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors flex items-center justify-center gap-1.5"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#114B36]" />
          <span>Pasang Aplikasi</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'hero'
            ? 'px-5 py-3 rounded-lg border border-[#114B36]/30 bg-white text-sm font-medium text-[#114B36] hover:bg-[#114B36]/5 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0'
            : 'px-3 py-2 rounded-lg border border-[#DCD7CE] bg-white text-xs font-medium text-[#161615] hover:bg-[#F3F1ED] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5 text-[#114B36]" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  // iOS Safari flow (Share -> Add to Home Screen)
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className={
            variant === 'footer'
              ? 'hover:text-[#161615] font-medium text-[#114B36] inline-flex items-center gap-1.5'
              : variant === 'admin'
              ? 'w-full px-4 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors flex items-center justify-center gap-1.5'
              : variant === 'hero'
              ? 'px-5 py-3 rounded-lg border border-[#DCD7CE] bg-white text-sm font-medium text-[#161615] hover:bg-[#F3F1ED] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0'
              : 'px-3 py-2 rounded-lg border border-[#DCD7CE] bg-white text-xs font-medium text-[#161615] hover:bg-[#F3F1ED] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0'
          }
        >
          <Smartphone className="w-3.5 h-3.5 text-[#114B36]" />
          <span>Pasang di iPhone</span>
        </button>

        {showGuideModal && (
          <InstallGuideModal
            isIOS
            storeName={storeName}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  // Fallback guide link only in quiet footer/admin when Chrome hasn't emitted beforeinstallprompt yet (e.g. iframe preview)
  if (variant === 'footer' || variant === 'admin') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className={
            variant === 'admin'
              ? 'w-full px-4 py-2 rounded-lg border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors flex items-center justify-center gap-1.5'
              : 'hover:text-[#161615] inline-flex items-center gap-1.5'
          }
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Install di Chrome</span>
        </button>

        {showGuideModal && (
          <InstallGuideModal
            isIOS={false}
            storeName={storeName}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  return null;
};

function InstallGuideModal({
  isIOS,
  storeName,
  onClose,
}: {
  isIOS: boolean;
  storeName: string;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label={`Pasang Aplikasi ${storeName}`}
    >
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-sm rounded-xl bg-white border border-[#E6E2DC] p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#161615]">
              Pasang {storeName} ke Layar Utama
            </h3>
            <p className="text-xs text-[#6B6760] mt-1">
              Buka lebih cepat layaknya aplikasi tanpa mengetik ulang alamat web.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B6760] hover:bg-[#F3F1ED]"
            aria-label="Tutup panduan install"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="text-xs text-[#4A4742] space-y-2 leading-relaxed list-decimal pl-4">
            <li>
              Ketuk ikon <strong>Bagikan (Share)</strong> pada bilah Safari di bagian bawah atau atas layar.
            </li>
            <li>
              Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
            </li>
            <li>
              Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas.
            </li>
          </ol>
        ) : (
          <ol className="text-xs text-[#4A4742] space-y-2 leading-relaxed list-decimal pl-4">
            <li>
              Buka tautan aplikasi ini langsung di browser <strong>Google Chrome</strong> (bukan di dalam pratinjau/iframe).
            </li>
            <li>
              Ketuk menu titik tiga <strong>⋮</strong> di pojok kanan atas Chrome (atau ikon install di bilah alamat laptop).
            </li>
            <li>
              Pilih <strong>Tambahkan ke layar utama / Install App</strong> lalu konfirmasi <strong>Install</strong>.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-lg bg-[#114B36] text-white text-xs font-semibold hover:bg-[#0D3B2A] transition-colors"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}
