import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Terjadi gangguan saat memuat atau menyimpan data.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Akses ditolak oleh aturan keamanan database. Pastikan Anda masuk dengan akun yang berwenang.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Kuota harian database gratis telah tercapai dan akan direset esok hari.';
      }

      return (
        <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6 text-[#161615]">
          <div className="max-w-md w-full bg-white rounded-xl border border-[#E6E2DC] p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold">Kendala Koneksi Data</h1>
            <p className="text-sm text-[#4A4742] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#114B36] text-white text-sm font-semibold hover:bg-[#0D3B2A]"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
