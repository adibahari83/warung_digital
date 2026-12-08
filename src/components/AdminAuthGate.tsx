import React, { useEffect, useState } from 'react';
import { Lock, Eye, EyeOff, ArrowLeft, ShieldCheck } from 'lucide-react';
import type { AdminAuthStatus } from '../types';

interface AdminAuthGateProps {
  storeName: string;
  needsSetup: boolean;
  onCheckStatus: () => Promise<AdminAuthStatus>;
  onClaimPasscode: (passcode: string) => Promise<void>;
  onLogin: (passcode: string) => Promise<void>;
  onBackToStore: () => void;
}

export function AdminAuthGate({
  storeName,
  needsSetup,
  onCheckStatus,
  onClaimPasscode,
  onLogin,
  onBackToStore,
}: AdminAuthGateProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    onCheckStatus()
      .catch(() => {})
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [onCheckStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsSetup) {
      if (passcode.trim().length < 4) {
        setError('Kata sandi minimal 4 karakter.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      setSubmitting(true);
      try {
        await onClaimPasscode(passcode);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengatur kata sandi.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!passcode) {
      setError('Masukkan kata sandi admin.');
      return;
    }

    setSubmitting(true);
    try {
      await onLogin(passcode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kata sandi salah.');
    } finally {
      setSubmitting(false);
    }
  };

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

        {checking ? (
          <div className="py-10 text-center text-sm text-neutral-500">
            Memeriksa status akses admin...
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-9 h-9 rounded-lg bg-[#114B36]/10 text-[#114B36] flex items-center justify-center shrink-0">
                {needsSetup ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              </div>
              <div>
                <h1 className="text-lg font-semibold text-neutral-900">
                  {needsSetup ? 'Aktivasi Kata Sandi Admin' : 'Masuk Dasbor Admin'}
                </h1>
                <p className="text-xs text-neutral-500">
                  {needsSetup
                    ? 'Atur kata sandi admin pertama kali untuk mengamankan dasbor.'
                    : 'Masukkan kata sandi untuk mengelola pesanan, menu, dan stok.'}
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-xs font-medium text-neutral-700">
                  {needsSetup ? 'Kata Sandi Baru' : 'Kata Sandi Admin'}
                </span>
                <div className="relative mt-1.5">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    autoFocus
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Masukkan kata sandi..."
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
                    aria-label={showPasscode ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              {needsSetup && (
                <label className="block">
                  <span className="text-xs font-medium text-neutral-700">
                    Konfirmasi Kata Sandi
                  </span>
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    required
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Ulangi kata sandi..."
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-[#114B36]"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A] disabled:opacity-50 transition-colors"
              >
                {submitting
                  ? 'Memverifikasi...'
                  : needsSetup
                  ? 'Simpan & Buka Dasbor'
                  : 'Masuk ke Dasbor'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
