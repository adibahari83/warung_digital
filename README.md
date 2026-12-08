# Kala Rasa — Etalase Warung & Dasbor Kasir Real-Time (Open Source)

Aplikasi web pemesanan makanan/minuman sekaligus dasbor kasir & admin (`/admin`) yang tersinkronisasi **real-time** menggunakan **Firebase (Firestore & Login Google)** dan siap di-deploy gratis ke **Vercel** serta dapat di-install sebagai aplikasi HP/desktop (**PWA**).

---

## Fitur Utama

- **Etalase Pembeli (`/`)**: Katalog menu per kategori, pencarian, keranjang belanja, pelacakan status pesanan real-time, serta tombol **Install Aplikasi (PWA)**.
- **Pembayaran Fleksibel & Nyata**: Mendukung **QRIS** (upload barcode sendiri), **Transfer Bank** (nama bank, no. rekening, atas nama), **E-Wallet** (GoPay/DANA/OVO/ShopeePay), dan **Tunai / Kasir**, masing-masing bisa diaktifkan/nonaktifkan dari Admin.
- **Setup Admin Otomatis & Manajemen Email Admin**: Akun Google pertama yang membuka `/admin` saat toko masih baru otomatis menjadi **Admin Utama** tanpa perlu edit kode, lalu bisa menambah atau menghapus email admin lain langsung dari menu **Akses Admin**.
- **Dasbor Admin (`/admin`)**:
  - Kelola menu, foto produk (otomatis terkompresi), harga, dan ketersediaan stok.
  - Konfirmasi pembayaran pesanan dan ubah status penyajian secara real-time.
  - **Backup & Restore (`.json`)**, **Ekspor Laporan (`.csv`)**, serta **Pembersihan Data Periodik** (hapus riwayat lama agar kuota gratis tetap lega).

---

## Panduan Lengkap: Pakai Repo Ini untuk Warung Anda Sendiri

Repo ini bisa langsung digunakan ulang oleh siapa saja secara gratis menggunakan akun **GitHub + Vercel + Firebase** masing-masing, **tanpa perlu mengedit email di dalam kode**.

### Langkah 1 — Buat Project Firebase Sendiri (Gratis)
1. Buka [Firebase Console](https://console.firebase.google.com) dan login dengan akun Google Anda.
2. Klik **Create a project** (Buat project baru), beri nama sesuai warung Anda.
3. Aktifkan **Authentication**:
   - Masuk ke menu **Build → Authentication → Get started**.
   - Di tab **Sign-in method**, pilih **Google**, aktifkan (**Enable**), pilih email dukungan, lalu **Save**.
4. Aktifkan **Firestore Database**:
   - Masuk ke menu **Build → Firestore Database → Create database**.
   - Pilih lokasi terdekat (misalnya `asia-southeast2` Jakarta atau `asia-southeast1` Singapura).
   - Mulai dengan mode produksi (**Start in production mode**).
5. Ambil konfigurasi aplikasi Web:
   - Klik ikon gerigi di kiri atas (**Project settings**) → gulir ke **Your apps** → klik ikon Web **`</>`** → daftarkan app.
   - Salin nilai `firebaseConfig` ke file **`firebase-applet-config.json`** di root repository:

```json
{
  "projectId": "PROJECT_ID_ANDA",
  "appId": "APP_ID_ANDA",
  "apiKey": "API_KEY_ANDA",
  "authDomain": "PROJECT_ID_ANDA.firebaseapp.com",
  "firestoreDatabaseId": "(default)",
  "storageBucket": "PROJECT_ID_ANDA.firebasestorage.app",
  "messagingSenderId": "SENDER_ID_ANDA"
}
```

> **Catatan:** Jika membuat database standar baru langsung di Firebase Console, isi `"firestoreDatabaseId": "(default)"`.

---

### Langkah 2 — Publish Aturan Database ke Firebase (Wajib!)
> **Penting:** Upload ke GitHub dan Vercel **hanya memperbarui tampilan web**, tidak ikut mengirim aturan database ke Firebase.

1. Buka **Firebase Console → Firestore Database → tab Rules**.
2. Hapus isi aturan bawaan yang ada di editor.
3. Buka file **`firestore.rules`** dari repository ini, salin **seluruh isinya**, lalu tempel ke editor Rules di Firebase Console.
4. Klik tombol **Publish**.

---

### Langkah 3 — Deploy Gratis ke Vercel
1. Simpan (commit & push) perubahan Anda ke repository GitHub.
2. Buka [Vercel](https://vercel.com), login dengan GitHub, lalu klik **Add New → Project** dan pilih repository Anda.
3. Konfigurasi build (`npm run build` dan output `dist`) serta routing halaman `/admin` sudah otomatis diatur oleh file `vercel.json`.
4. Klik **Deploy** dan tunggu hingga status berubah menjadi **Ready**.

---

### Langkah 4 — Daftarkan Domain Vercel di Firebase Authentication
Jika langkah ini terlewat, saat login Google di website Vercel akan muncul error: *"Domain ... belum diizinkan di Firebase Authentication"*.

1. Salin domain Vercel Anda (contoh: `warung-anda.vercel.app`, **tanpa** `https://` dan **tanpa** `/`).
2. Buka **Firebase Console → Build → Authentication → tab Settings → Authorized domains**.
3. Klik **Add domain**, tempel domain Vercel Anda, lalu klik **Add**.

---

### Langkah 5 — Klaim Admin Pertama Kali & Pengaturan Toko
1. Buka `https://domain-vercel-anda.vercel.app/admin`.
2. Karena toko masih baru, klik **Masuk Google & Jadi Admin Utama** lalu pilih akun Google pemilik warung.
3. Akun Google pertama tersebut otomatis terkunci sebagai **Admin Utama**, sekaligus membuat menu awal dan pengaturan toko default di Firestore.
4. Untuk menambahkan email Google kasir/admin lain, cukup masuk ke menu **Akses Admin** di sidebar `/admin`, ketik alamat email Google-nya, lalu klik **Tambah Admin** — tidak perlu edit kode lagi!
5. Masuk ke menu **Pengaturan Toko** untuk mengganti nama warung, rekening bank, nomor e-wallet, dan upload foto barcode **QRIS** Anda.

---

## Menjalankan di Komputer Lokal (Untuk Developer)

```bash
npm install
npm run dev
```

Untuk build versi produksi:

```bash
npm run build
```

---

## Prompt Lengkap untuk Membuat Ulang di Google AI Studio

Jika Anda ingin membuat aplikasi serupa dari nol di **Google AI Studio Build** (atau memodifikasi konsepnya untuk jenis toko lain), salin seluruh prompt terstruktur di bawah ini lalu sesuaikan `[Nama Toko]` dan jenis produknya:

```text
Buatkan aplikasi web e-commerce kuliner & dasbor kasir real-time berbahasa Indonesia (contoh nama toko: "[Nama Toko]") dengan desain editorial modern yang bersih, responsif di desktop maupun HP, dan siap di-deploy gratis ke Vercel serta mendukung PWA (bisa di-install sebagai aplikasi).

1. ARSITEKTUR CLOUD, VERCEL & OPEN-SOURCE
- Gunakan React + Vite + TypeScript + Tailwind CSS sebagai aplikasi SPA 100% client-side yang terhubung langsung ke Firebase (Cloud Firestore + Firebase Authentication Login Google), tanpa bergantung pada server Express/WebSocket lokal agar langsung berjalan saat di-deploy statis ke Vercel.
- Sertakan file `vercel.json` dengan rewrite SPA yang mengecualikan aset statis dan file PWA (`manifest.webmanifest`, `sw.js`, `workbox-*.js`, `registerSW.js`, ikon) sehingga rute `/admin` tidak mengalami 404 di Vercel.
- Pastikan `.gitignore` mengecualikan folder lokal/sensitif agar aman dipublikasikan sebagai repository open-source di GitHub.
- Siapkan aturan keamanan `firestore.rules` dan `firebase-blueprint.json` yang ketat (PII pembeli terlindungi, hanya admin terverifikasi yang bisa ubah menu, harga, pengaturan toko, dan mengonfirmasi pembayaran Lunas).

2. LOGIN ADMIN OTOMATIS & MANAJEMEN EMAIL ADMIN (TANPA EDIT KODE)
- Jangan hardcode email admin di dalam kode. Gunakan sistem klaim pemilik pertama kali: saat toko masih baru (dokumen status klaim belum ada), akun Google terverifikasi pertama yang membuka `/admin` dan menekan tombol klaim otomatis ditetapkan dan dikunci secara atomik sebagai Admin Utama di Firestore.
- Di dalam `/admin`, buatkan tab khusus "Akses Admin" agar Admin dapat melihat daftar email admin, menambahkan alamat email Google kasir/admin lain cukup dengan mengetikkan emailnya, serta menghapus akses admin tambahan (dengan perlindungan agar Admin Utama dan akun yang sedang dipakai tidak terhapus).
- Pada halaman pembeli (`/`), wajibkan login Google saat checkout agar riwayat pesanan (`buyerUid`) tersimpan di cloud dan bisa dipantau dari perangkat mana saja.

3. ETALASE PEMBELI (/) & PELACAKAN REAL-TIME
- Header rapi berisi nama toko, navigasi (Beranda, Menu, Cerita Dapur, Pesanan Saya), dan tombol Keranjang.
- Katalog menu dengan filter kategori, pencarian, tampilan stok tersisa real-time, modal detail menu, dan keranjang belanja geser (drawer) dengan perhitungan subtotal, biaya layanan (%), pilihan layanan (Makan di Tempat / Ambil Sendiri / Kirim Kurir), dan catatan dapur.
- Saat membuat pesanan, gunakan transaksi Firestore atomik untuk memotong stok menu sekaligus mencatat log mutasi stok dan nomor urut pesanan.
- Modal "Pesanan Saya" menampilkan progres dapur secara real-time (Pesanan Baru → Diproses → Siap Diambil → Selesai), notifikasi suara saat status lunas, dan tombol "Ubah Metode Pembayaran" selama status masih Menunggu Pembayaran.

4. SISTEM PEMBAYARAN NYATA (TANPA DATA DUMMY OTOMATIS)
- Di menu "Pengaturan Toko" pada `/admin`, sediakan pengaturan lengkap agar pemilik toko bisa mengaktifkan/menonaktifkan dan mengisi sendiri tujuan pembayaran asli:
  1) QRIS Instan: input Nama Merchant + unggah foto gambar barcode QRIS asli milik toko.
  2) Transfer Bank: input Nama Bank, Nomor Rekening, dan Atas Nama pemilik rekening.
  3) E-Wallet (GoPay / DANA / OVO / ShopeePay): input Jenis E-Wallet, Nomor HP/Akun, dan Atas Nama.
  4) Tunai / Bayar di Kasir (COD).
- Jangan pernah membuat nomor Virtual Account palsu atau kode QR dummy otomatis. Jika metode non-tunai belum diisi nomor/barcode-nya oleh admin, nonaktifkan pilihannya saat checkout agar pembeli tidak salah transfer. Tampilkan tombol "Salin" untuk nomor rekening/e-wallet di modal pembayaran pembeli.

5. DASBOR ADMIN (/admin), MEDIA, BACKUP & PEMBERSIHAN PERIODIK
- Tab Pesanan Masuk: filter status, pencarian, tombol "Konfirmasi Lunas", tombol lanjut tahap dapur, dan tombol "Batalkan" (yang otomatis mengembalikan stok menu via transaksi).
- Tab Menu & Foto: tambah/edit/hapus menu, unggah foto produk dari perangkat yang otomatis dikompresi (disimpan aman di koleksi Firestore `/media/{id}`), dan kontrol stok cepat (-1, +1, +5).
- Tab Mutasi Stok: log audit seluruh perubahan stok dari pesanan, pembatalan, maupun restok admin.
- Tab Pengaturan Toko: atur nama toko, tagline, status buka/tutup toko, biaya layanan %, metode pembayaran, serta panel khusus untuk:
  - Unduh Backup Lengkap (.json) termasuk foto tersemat dan Upload & Pulihkan Backup (.json).
  - Ekspor Laporan Penjualan (.csv) siap buka di Excel.
  - Pembersihan Data Periodik (hapus transaksi selesai/batal lebih dari 7 hari / 30 hari / 90 hari / semua selesai beserta log mutasi stok, sambil melindungi pesanan yang masih aktif) untuk menghemat kuota gratis Firebase.

6. PROGRESSIVE WEB APP (PWA)
- Integrasikan `vite-plugin-pwa` dengan manifest lengkap, ikon PNG 192x192, 512x512, maskable, dan apple-touch-icon, tombol "Install Aplikasi" di etalase & admin, serta indikator offline.
```

---

## Catatan Open Source

Silakan gunakan, modifikasi, dan sesuaikan aplikasi ini untuk kebutuhan warung, kafe, atau UMKM Anda masing-masing. Pastikan Anda selalu meninjau aturan `firestore.rules` dan tidak mempublikasikan file backup data pribadi (folder `data/` sudah diabaikan otomatis oleh `.gitignore`).
