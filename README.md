# Catatan Keuangan

Aplikasi keuangan pribadi berbasis web yang berjalan langsung di browser. Data utama tetap disimpan pada perangkat pengguna; Cloudflare Pages Function hanya memproses permintaan AI yang dijalankan secara eksplisit.

## Fitur

- Pemasukan dan pengeluaran multi-item
- Tunai, rekening, e-wallet, dan transfer antar dompet
- Anggaran, transaksi berulang, dan target tabungan
- Grafik, rekap gambar/PDF, CSV, serta backup JSON
- Foto struk dibaca AI (barang, diskon, pajak, total, tanggal, jam), dengan OCR di perangkat sebagai cadangan
- Foto barang dikenali AI (nama, merek, jumlah, harga pada label atau perkiraan), dengan pendeteksi benda umum di perangkat sebagai cadangan
- Smart Input lewat teks atau suara bahasa Indonesia dan insight keuangan melalui Workers AI
- Backup opsional ke Google Drive
- PWA/offline melalui service worker

## Menjalankan pemeriksaan

Node.js diperlukan hanya untuk pemeriksaan pengembangan, bukan untuk menjalankan aplikasi.

```sh
npm run check
```

Untuk pengembangan lokal, sajikan folder ini melalui server HTTP localhost. Membuka `index.html` langsung dengan protokol `file:` tidak mendukung service worker maupun Google OAuth.

## Deploy ke Cloudflare Pages

Hubungkan repository GitHub ke Cloudflare Pages dan gunakan branch produksi `main`. Project ini tidak memerlukan build command; direktori output adalah root repository.

Tambahkan binding **Workers AI** bernama `AI` pada Settings → Bindings untuk environment Production dan Preview, lalu deploy ulang. Endpoint `functions/api/ai.js` tidak menggunakan API key di browser dan akan menolak permintaan jika binding belum tersedia.

### Memakai AI sendiri (opsional)

Layanan yang kompatibel dengan OpenAI Chat Completions bisa dipakai untuk Tanya AI, Insight, dan scan struk (modelnya harus bisa membaca gambar; untuk struk, Gemini dicoba lebih dulu bila tersedia). Isi di Settings → Variables and Secrets (Production), lalu deploy ulang:

| Nama | Contoh OpenRouter | Contoh DeepSeek |
| --- | --- | --- |
| `AI_BASE_URL` | `https://openrouter.ai/api/v1` | `https://api.deepseek.com` |
| `AI_MODEL` | ID model dari halaman Models | `deepseek-flash` |
| `AI_API_KEY` (tipe Secret) | key OpenRouter | key DeepSeek |

Jika gagal, aplikasi memakai `GEMINI_API_KEY` (bila ada), lalu Workers AI. Field `provider` pada respons `/api/ai` menunjukkan layanan yang menjawab. Jangan pernah menyimpan key di repository.

File `_headers` menyediakan header keamanan dasar dan aturan cache. `manifest.webmanifest`, `icon.svg`, dan `sw.js` menyediakan dukungan PWA.

Setelah mendapat domain `pages.dev`, tambahkan origin tersebut di Google Cloud Console pada OAuth Client ID bagian **Authorized JavaScript origins**. Contoh:

```text
https://nama-project.pages.dev
```

## Migrasi dari domain lama

Penyimpanan browser terikat pada origin. Data dari domain GitHub Pages tidak otomatis tersedia di domain Cloudflare Pages.

1. Export backup JSON dari domain lama.
2. Buka deployment Cloudflare Pages.
3. Import backup JSON.
4. Periksa saldo, transaksi, foto, dan koneksi Google Drive.
5. Pertahankan domain lama sampai migrasi selesai.

Jika hostname custom domain tidak berubah, penyimpanan browser tetap berada pada origin yang sama selama protokolnya tetap HTTPS.

## Privasi dan backup

Transaksi tersimpan di browser perangkat. Smart Input hanya mengirim kalimat yang dimasukkan pengguna beserta daftar kategori/dompet; Tanya AI mengirim pertanyaan, saldo, anggaran, target, dan transaksi terbaru ke layanan AI yang diatur; Scan struk dan Deteksi Barang mengirim foto yang dipilih setelah pengguna setuju; Insight mengirim ringkasan angka tanpa foto struk, token Drive, atau file backup. Input suara memakai API pengenal ucapan browser dengan bahasa `id-ID`; aplikasi tidak menyimpan rekaman audio dan hasil ucapan tetap harus diperiksa sebagai teks. Hasil AI selalu menjadi saran dan harus dikonfirmasi sebelum mengubah data.

Backup Google Drive menggunakan scope `drive.file`, sehingga aplikasi hanya dapat mengakses file yang dibuatnya sendiri. Tetap simpan backup JSON berkala sebelum mengganti perangkat, browser, atau domain.
