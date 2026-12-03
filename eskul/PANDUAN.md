# Panduan Pemasangan — Website Laporan Ekskul

Website ini memakai 3 layanan gratis:

| Bagian | Fungsi |
|---|---|
| **Google Sheets** | Database (pengguna, ekskul, siswa, jadwal, laporan) |
| **Google Apps Script** | "Server": login, cek jadwal, simpan laporan, unggah foto ke Google Drive |
| **Netlify** | Menampilkan website (folder `eskul/`) |

---

## Langkah 1 — Siapkan Google Sheets & Apps Script

1. Buka <https://sheets.new> (login dengan akun Google sekolah). Beri nama, mis. **Database Laporan Ekskul**.
2. Klik menu **Ekstensi → Apps Script**.
3. Hapus isi `Code.gs`, lalu tempel seluruh isi file **`apps-script/Code.gs`**. Klik **Simpan** (ikon disket).
4. (Disarankan) Klik ⚙️ **Setelan Proyek** → centang **Tampilkan file manifes "appsscript.json"** → buka file `appsscript.json` dan ganti isinya dengan file **`apps-script/appsscript.json`**. Simpan.
5. Di bagian atas editor, pilih fungsi **`setup`** → klik **Jalankan**.
   - Akan muncul permintaan izin → **Tinjau izin** → pilih akun → **Lanjutan** → **Buka (tidak aman)** → **Izinkan**.
   - Setelah selesai, Spreadsheet berisi sheet: `Users`, `Ekskul`, `Siswa`, `Laporan`, `IzinKhusus`, `Pengaturan`.
   - Akun awal: **admin / admin123** (segera ganti di menu *Akun*).
   - Ingin username/password admin sendiri? Sebelum menjalankan `setup`, ubah bagian **`ADMIN_AWAL`** di baris atas `Code.gs`.
   - **Lupa password admin** atau ingin menambah admin lain: ubah `ADMIN_AWAL`, lalu jalankan fungsi **`buatAkunAdmin`** dari editor Apps Script.

### Menambahkan akun guru ekskul (oleh admin)
1. Masuk sebagai admin → menu **Kelola Data** → tab **Pengguna** → **+ Pengguna**.
2. Isi nama, username, password (min. 6 karakter), pilih peran **Guru**.
3. Di bagian **Ekskul yang diampu**, centang ekskul yang dibina guru tersebut (boleh lebih dari satu).
   - Ekskul belum ada di daftar? Klik **+ Ekskul lain** → ketik namanya → **Tambah**. Ekskul baru otomatis dibuat.
4. Klik **Simpan**. Kolom *Ekskul diampu* di tabel Pengguna langsung terisi.
5. Atur **hari jadwal** setiap ekskul di tab **Ekskul** (ekskul tanpa jadwal ditandai **Belum diatur** dan belum bisa dilaporkan guru).
6. Berikan username & password kepada guru. Guru bisa mengganti password sendiri di menu **Akun**.

### Akun guru awal (11 guru sekolah)
- Saat `setup` dijalankan, akun untuk 11 guru (daftar `GURU_AWAL` di `Code.gs`) dibuat otomatis dengan **password awal `guru123`**. Username = nama depan huruf kecil: `elida`, `saida`, `juliana`, `sophia`, `warren`, `hanna`, `lasma`, `joel`, `mikhael`, `ane`, `yevana`.
- Admin tinggal membuka tiap guru pembina → centang **Ekskul yang diampu** → **Simpan**.
- Setelah semua pembina ditentukan, klik **🗑 Hapus guru tanpa ekskul** di tab Pengguna: semua akun guru yang tidak mengampu ekskul dihapus sekaligus (atau hapus satu per satu lewat tombol **Hapus** di form).
- Minta guru pembina segera mengganti password di menu **Akun**.
- Ingin mengembalikan guru yang terhapus? Tambah lewat **+ Pengguna**, atau jalankan fungsi **`buatAkunGuruAwal`** dari editor Apps Script (hanya menambahkan yang belum ada).

> Saat `setup` dijalankan, 8 ekskul awal otomatis dibuat: **Basket, Futsal, Tari Tradisional, Modern Dance, Lukis, Ansambel Musik, Koding, Gitar** (daftar bisa diubah di `EKSKUL_AWAL` pada `Code.gs`).

## Langkah 2 — Terbitkan Apps Script sebagai Aplikasi Web

1. Klik **Terapkan → Deployment baru**.
2. Klik ⚙️ di samping "Pilih jenis" → **Aplikasi web**.
3. Isi:
   - **Jalankan sebagai:** Saya
   - **Yang memiliki akses:** Siapa saja
4. Klik **Terapkan**, lalu **salin URL Aplikasi web** (berakhiran `/exec`).

> ⚠️ Setiap kali `Code.gs` diubah, buka **Terapkan → Kelola deployment → ✏️ Edit → Versi: Versi baru → Terapkan**. URL tetap sama.

## Langkah 3 — Hubungkan Website

Buka file **`index.html`** (website hanya terdiri dari satu file ini), cari bagian **KONFIGURASI** di dekat bagian bawah, lalu ganti URL-nya:

```js
window.CONFIG = {
  API_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec'
};
```

## Langkah 4 — Upload ke Netlify

**Cara cepat (tanpa GitHub):**
1. Buka <https://app.netlify.com/drop>.
2. Seret (drag) **folder `eskul`** ke halaman tersebut. Selesai — website langsung online.

**Cara dari GitHub (otomatis update):**
1. Netlify → **Add new site → Import an existing project → GitHub** → pilih repositori ini.
2. **Base directory:** `eskul` · **Build command:** (kosongkan) · **Publish directory:** `eskul`
3. Klik **Deploy**. Nama situs bisa diganti di *Site configuration → Change site name*.

---

## Langkah 5 — Isi Data Awal (login sebagai admin)

Menu **Kelola Data**:

1. **Pengaturan Sekolah** — nama sekolah, alamat, kota, tahun ajaran, nama & NIP Kepala Sekolah, URL logo (muncul di kop laporan cetak).
2. **Pengguna** — buat akun guru pembina dan Kepala Sekolah (peran: *Guru* / *Kepala Sekolah* / *Admin*).
3. **Ekskul** — nama ekskul, **hari jadwal**, jam, tempat, dan guru pembina.
4. **Siswa** — tambah satu per satu atau tombol **Tambah banyak** (tempel `Nama; Kelas` per baris, bisa salin dari Excel).

> 💡 Data juga bisa diketik/ditempel langsung di Google Sheets. Kolom `id` boleh dikosongkan (terisi otomatis), kolom `ekskul` di sheet Siswa boleh diisi **nama ekskul**, dan password di sheet Users boleh diketik biasa — otomatis dienkripsi saat pengguna pertama kali login.

---

## Cara Kerja Aturan Jadwal

- Guru **hanya bisa mengisi laporan pada hari jadwal ekskulnya, untuk tanggal hari itu**.
- Tanggal yang belum terjadi selalu ditolak.
- **Admin** bisa mengisi/mengubah laporan untuk tanggal kapan pun.
- **Izin di luar jadwal** (menu *Kelola Data → Izin Di Luar Jadwal*):
  - Pilih ekskul (atau semua ekskul), **tanggal kegiatan** yang dibuka, dan **batas pengisian**.
  - Contoh: guru lupa lapor hari Jumat 4 Des → buka izin tanggal 4 Des, batas pengisian Senin 7 Des.
  - Contoh: ada latihan tambahan hari Sabtu → buka izin untuk hari Sabtu tersebut.

## Fitur per Peran

| Fitur | Guru | Admin | Kepala Sekolah |
|---|:-:|:-:|:-:|
| Isi laporan (presensi, materi, foto) | ✅ ekskul sendiri | ✅ semua, kapan saja | – |
| Tombol **Tandai Semua Hadir** | ✅ | ✅ | – |
| Riwayat laporan + detail foto | ✅ | ✅ (+ hapus) | ✅ |
| Laporan bulanan siap cetak | ✅ ekskul sendiri | ✅ | ✅ |
| Rekap semua ekskul (cetak) | – | ✅ | ✅ |
| Dasbor (jadwal hari ini, status lapor) | – | ✅ | ✅ |
| Kelola pengguna/ekskul/siswa/izin | – | ✅ | – |

## Laporan Bulanan (Cetak / PDF)

Menu **Laporan Bulanan** → pilih ekskul, bulan, dan **Jenis cetakan** → **Tampilkan Laporan** → **Cetak / Simpan PDF**.

- **Laporan bulanan lengkap** (format resmi): kop sekolah, identitas ekskul, ringkasan (jadwal, terlaksana, belum lapor, rata-rata kehadiran), daftar kegiatan + materi, daftar hadir siswa, dokumentasi foto, dan tanda tangan Kepala Sekolah & Pembina.
- **Daftar hadir siswa**: kop sekolah, identitas ekskul, tabel nama siswa dengan kotak per pertemuan (✓ = hadir, kosong = tidak hadir), **jumlah hadir per siswa**, persentase, baris **jumlah hadir per pertemuan**, dan tanda tangan.

Tips cetak: pada jendela cetak pilih **Ukuran A4**, matikan **Header dan footer**, dan aktifkan **Grafis latar belakang**.

---

## Catatan & Batasan

- Foto otomatis dikompres di HP/laptop sebelum diunggah (±200–400 KB), disimpan di folder Google Drive **"Foto Laporan Ekskul"** milik akun yang men-deploy, dengan akses "siapa saja yang memiliki link".
  - Jika akun Google sekolah (Workspace) melarang berbagi publik, foto mungkin tidak tampil di website — gunakan akun Gmail biasa atau minta admin Workspace mengizinkan.
- Respons Apps Script ±1–3 detik per aksi — wajar untuk skala satu sekolah.
- Sesi login berlaku 6 jam sejak aktivitas terakhir. Setelah 5x salah password, login dikunci 5 menit.
- **Cadangan data:** cukup buat salinan Spreadsheet secara berkala (*File → Buat salinan*).
