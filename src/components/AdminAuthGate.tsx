import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck, LogOut, Sparkles } from 'lucide-react';

interface AdminAuthGateProps {
  storeName: string;
  authReady: boolean;
  isStoreClaimed: boolean | null;
  currentUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified: boolean;
  } | null;
  onSignInGoogle: () => Promise<void>;
  onClaimAdmin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onBackToStore: () => void;
}

export function AdminAuthGate({
  storeName,
  authReady,
  isStoreClaimed,
  currentUser,
  onSignInGoogle,
  onClaimAdmin,
  onLogout,
  onBackToStore,
}: AdminAuthGateProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onSignInGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimFirstAdmin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onClaimAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menetapkan admin utama.');
    } finally {
      setSubmitting(false);
    }
  };

  const ready = authReady && isStoreClaimed !== null;

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col items-center justify-center p-6 text-neutral-900">
      <div className="w-full max-w-md bg-white rounded-xl border border-neutral-200 p-8">
        <div className="flex items-center justify-between mb-6">
          <span className="font-display text-lg font-semibold text-neutral-900">
            {storeName}
          </span>
          <button
            type="button"
            onClick={onBackToStore}
            className="text-xs font-medium text-neutral-600 hover:text-neutral-900 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Etalase</span>
          </button>
        </div>

        {!ready ? (
          <div className="py-10 text-center text-sm text-neutral-500">
            Memeriksa status akses admin...
          </div>
        ) : isStoreClaimed === false ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#114B36]/10 text-[#114B36] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-neutral-900">
                  Pengaturan Admin Pertama Kali
                </h1>
                <p className="text-xs text-neutral-500">
                  Toko ini masih baru dan belum memiliki Admin Utama.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#114B36]/5 border border-[#114B36]/20 text-xs text-neutral-700 leading-relaxed">
              Akun Google pertama yang Anda gunakan di sini akan menjadi <strong>Admin Utama</strong>. Setelah masuk, Anda bisa menambah atau menghapus email admin lain langsung dari menu <strong>Akses Admin</strong>.
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                {error}
              </div>
            )}

            {currentUser ? (
              <div className="space-y-3">
                <p className="text-xs text-neutral-600">
                  Akun Google aktif: <strong className="text-neutral-900">{currentUser.email}</strong>
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleClaimFirstAdmin}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Menyiapkan Admin...' : 'Jadikan Akun Ini Admin Utama'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onLogout}
                  className="w-full py-2 px-4 rounded-lg border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50 inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Gunakan Akun Google Lain</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleClaimFirstAdmin}
                className="w-full py-2.5 px-4 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Membuka Login Google...' : 'Masuk Google & Jadi Admin Utama'}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#114B36]/10 text-[#114B36] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-neutral-900">
                  Masuk Dasbor Admin
                </h1>
                <p className="text-xs text-neutral-500">
                  Gunakan akun Google yang sudah terdaftar di Akses Admin toko.
                </p>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                {error}
              </div>
            )}

            {currentUser ? (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-3">
                <p className="text-xs text-amber-900 leading-relaxed">
                  Anda sedang masuk sebagai <strong>{currentUser.email}</strong>, namun email ini belum didaftarkan di menu <strong>Akses Admin</strong> oleh pemilik toko.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-3.5 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800 inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Ganti Akun Google</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 px-4 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Membuka Login Google...' : 'Masuk dengan Akun Google'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
