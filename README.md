# Kala Rasa — Etalase Warung & Dasbor Kasir Real-Time (Open Source)

Aplikasi web pemesanan makanan/minuman sekaligus dasbor kasir & admin (`/admin`) yang tersinkronisasi **real-time** menggunakan **Firebase (Firestore & Login Google)** dan siap di-deploy gratis ke **Vercel** serta dapat di-install sebagai aplikasi HP/desktop (**PWA**).

---

## Fitur Utama

- **Etalase Pembeli (`/`)**: Katalog menu per kategori, pencarian, keranjang belanja, pelacakan status pesanan real-time, serta tombol **Install Aplikasi (PWA)**.
- **Pembayaran Fleksibel**: Mendukung QRIS (dengan upload gambar barcode QRIS sendiri dari admin), Virtual Account, E-Wallet, dan Tunai/Kasir.
- **Dasbor Admin (`/admin`)**:
  - Kelola menu, foto produk (otomatis terkompresi), harga, dan ketersediaan stok.
  - Konfirmasi pembayaran pesanan dan ubah status penyajian secara real-time.
  - Ubah nama warung, subjudul, biaya layanan, status buka/tutup toko, dan QRIS toko.
  - **Backup & Restore (`.json`)**, **Ekspor Laporan**, serta **Pembersihan Data Periodik** (hapus riwayat lama agar kuota gratis tetap lega).

---

## Panduan Lengkap: Pakai Repo Ini untuk Warung Anda Sendiri

Repo ini bisa langsung digunakan ulang oleh siapa saja secara gratis menggunakan akun **GitHub + Vercel + Firebase** masing-masing.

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

### Langkah 2 — Ganti Email Admin (Wajib di 2 File)
Agar hanya akun Google Anda yang dapat mengakses halaman `/admin` dan mengubah data toko, ubah alamat email admin pada **2 file berikut**:

1. **File `src/firebase.ts`** (sekitar baris 11):
   ```ts
   export const BOOTSTRAPPED_ADMIN_EMAIL = 'email-admin-anda@gmail.com';
   ```
   *(Mengatur agar tampilan website mengenali email Anda sebagai admin).*

2. **File `firestore.rules`** (sekitar baris 32):
   ```text
   function isBootstrappedAdmin() {
     return isVerifiedUser() && request.auth.token.email == 'email-admin-anda@gmail.com';
   }
   ```
   *(Mengatur keamanan di server database Firebase agar hanya email Anda yang diizinkan mengedit menu, stok, pengaturan toko, dan pembayaran).*

*(Opsional)* Jika ingin menyesuaikan catatan keamanan, Anda juga dapat memperbarui email contoh di `security_spec.md`.

---

### Langkah 3 — Publish Aturan Database ke Firebase (Wajib!)
> **Penting:** Upload/push ke GitHub dan Vercel **hanya memperbarui tampilan web**, tidak ikut mengirim file `firestore.rules` ke Firebase. Langkah ini **wajib** dilakukan setiap kali Anda mengubah `firestore.rules`.

1. Buka **Firebase Console → Firestore Database → tab Rules**.
2. Hapus isi aturan bawaan yang ada di editor.
3. Buka file **`firestore.rules`** dari repository ini, salin **seluruh isinya**, lalu tempel ke editor Rules di Firebase Console.
4. Klik tombol **Publish**.

---

### Langkah 4 — Deploy Gratis ke Vercel
1. Simpan (commit & push) semua perubahan Anda ke repository GitHub.
2. Buka [Vercel](https://vercel.com), login dengan GitHub, lalu klik **Add New → Project** dan pilih repository Anda.
3. Konfigurasi build (`npm run build` dan output `dist`) serta routing halaman `/admin` sudah otomatis diatur oleh file `vercel.json`.
4. Klik **Deploy** dan tunggu hingga status berubah menjadi **Ready**.

---

### Langkah 5 — Daftarkan Domain Vercel di Firebase Authentication
Jika langkah ini terlewat, saat login Google di website Vercel akan muncul error: *"Domain ... belum diizinkan di Firebase Authentication"*.

1. Salin domain Vercel Anda (contoh: `warung-anda.vercel.app`, **tanpa** `https://` dan **tanpa** `/`).
2. Buka **Firebase Console → Build → Authentication → tab Settings → Authorized domains**.
3. Klik **Add domain**, tempel domain Vercel Anda, lalu klik **Add**.

---

### Langkah 6 — Buka `/admin` & Sesuaikan Nama Warung
1. Buka `https://domain-vercel-anda.vercel.app/admin`.
2. Klik **Masuk dengan Akun Google** menggunakan email admin yang sudah Anda daftarkan di Langkah 2.
3. Saat admin masuk untuk pertama kali, aplikasi otomatis membuat katalog menu awal dan pengaturan toko default di Firestore.
4. Masuk ke menu **Pengaturan Toko** di `/admin` untuk mengganti:
   - Nama warung / toko
   - Subjudul & biaya layanan
   - Upload foto barcode **QRIS** milik warung Anda

---

## Mengganti Email Admin pada Website yang Sudah Jalan

Jika website sudah aktif di Vercel dan Anda **hanya ingin mengganti akun Google admin** (tanpa membuat project Firebase baru):

### Cara A — Ganti Admin Utama Permanen
1. Ubah email di **`src/firebase.ts`** (`BOOTSTRAPPED_ADMIN_EMAIL`).
2. Ubah email di **`firestore.rules`** (`isBootstrappedAdmin`).
3. **Push ke GitHub** agar Vercel otomatis deploy ulang website.
4. Salin isi terbaru **`firestore.rules`** lalu **Publish** di **Firebase Console → Firestore Database → Rules**.

### Cara B — Menambah Admin/Kasir Tambahan Tanpa Ubah Kode
1. Minta akun Google kasir/admin baru login satu kali di website Anda.
2. Buka **Firebase Console → Authentication → Users**, lalu salin **User UID** milik akun tersebut.
3. Buka **Firestore Database → Data**, buat/buka koleksi **`admins`**.
4. Tambahkan dokumen baru dengan **Document ID = User UID** tersebut dan isi 3 field:
   - `email` *(string)*: email Google admin baru
   - `addedBy` *(string)*: UID Anda
   - `createdAt` *(timestamp)*: waktu saat ini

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

## Catatan Open Source

Silakan gunakan, modifikasi, dan sesuaikan aplikasi ini untuk kebutuhan warung, kafe, atau UMKM Anda masing-masing. Pastikan Anda selalu meninjau aturan `firestore.rules` dan tidak mempublikasikan file backup data pribadi (folder `data/` sudah diabaikan otomatis oleh `.gitignore`).
