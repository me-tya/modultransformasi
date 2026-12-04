# Panduan Deploy Offline (Windows Server + Node.js + SQLite)

Aplikasi ini sudah disiapkan agar berjalan **100% tanpa internet** di server Windows dengan database **SQLite** yang tersimpan langsung di dalam folder aplikasi (`data/modultransformasi.db`) dan seluruh aset CDN/Font sudah dibundel di folder `vendor/`.

## Prasyarat di Server Windows
- **Node.js 22.5+ atau 24 LTS** (sudah memiliki modul `node:sqlite` bawaan, jadi **tidak perlu `npm install`** di server offline).

## Cara Menjalankan
1. Salin seluruh folder `ModulTransformasi` (termasuk `offline-server/` dan `vendor/`) ke server Windows.
2. Jalankan salah satu cara berikut:
   - **Klik ganda** `start-offline.bat`, atau
   - Via PowerShell / Command Prompt:
     ```powershell
     node offline-server\server.js
     ```
   - Untuk ganti port (default `8080`):
     ```powershell
     $env:PORT=80; node offline-server\server.js
     ```
3. Buka di browser: `http://<IP-SERVER>:8080/`

## Login Pertama Kali (Bootstrap Superadmin)
Saat pertama kali dijalankan dengan database kosong, server otomatis membuat akun awal:
- **Email:** `superadmin@kemenkeu.go.id`
- **Password:** `Transformasi#2026`

Setelah login, aplikasi akan menawarkan **Isi database** (bootstrap data awal) dan menjadikan akun tersebut sebagai Superadmin. Segera ganti kata sandi melalui menu akun dan buat akun pengguna lain dari **Pengaturan › Database / Pengguna**.

*(Opsional: ubah kredensial awal sebelum pertama kali jalan lewat environment variable `MT_INIT_EMAIL` dan `MT_INIT_PASSWORD`.)*

## Membuka Database dengan SQL Client & Backup
- **Lokasi file database:** `data\modultransformasi.db`
- **SQL Client:** File `.db` bisa dibuka langsung menggunakan **DB Browser for SQLite** atau **DBeaver** (driver SQLite).
- **Tabel yang tersedia:**
  - `documents (collection, doc_id, data_json, updated_at, updated_by)` — seluruh data aplikasi (WBS, program, charter, pengguna, lampiran, log, dll.)
  - `auth_users (uid, email, password_hash, salt, created_at, updated_at)` — akun login (password di-hash dengan `scrypt`)
  - `sessions (token, uid, email, created_at, expires_at)` — sesi login aktif
- **Backup:** Cukup salin folder `data\` (atau gunakan tombol **Backup All (JSON)** di menu **Pengaturan › Database**).

## Catatan Fitur Cloud-Only
Karena server tanpa internet, fitur eksternal berikut tidak aktif:
- **Asisten AI** (`mt-assistant` / `cm-assistant` via Groq API)
- **Reset kata sandi via email** (`mt-account` via Resend API — di mode offline, Superadmin dapat mereset langsung)
- **Sinkron hari libur online** (`tanggalmerah.upset.dev`)
- **OCR Tesseract.js** (file JS sudah lokal di `vendor/tesseract.min.js`, tetapi jika OCR gambar ingin dipakai offline penuh, file WASM + `ind.traineddata.gz` perlu diunduh tambahan)
