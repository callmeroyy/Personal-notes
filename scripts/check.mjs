import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const headers = fs.readFileSync(new URL('../_headers', import.meta.url), 'utf8');
const transcribe = fs.readFileSync(new URL('../functions/api/transcribe.js', import.meta.url), 'utf8');
const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));

const gagal = pesan => {
  console.error('GAGAL:', pesan);
  process.exitCode = 1;
};

const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!script) gagal('Script utama tidak ditemukan.');
else {
  try { new vm.Script(script, { filename: 'index.html' }); }
  catch (error) { gagal('Sintaks JavaScript tidak valid: ' + error.message); }
}

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
const duplikat = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
if (duplikat.length) gagal('ID HTML duplikat: ' + duplikat.join(', '));

const idSet = new Set(ids);
const referensi = script ? [...script.matchAll(/\$\(["']([^"']+)["']\)/g)].map(match => match[1]) : [];
const dinamis = new Set(['pesanSingkat', 'catatExtra', 'st-500', 'est-500']);
const hilang = [...new Set(referensi.filter(id => !idSet.has(id) && !dinamis.has(id)))];
if (hilang.length) gagal('Referensi elemen tidak ditemukan: ' + hilang.join(', '));

for (const file of ['manifest.webmanifest', 'icon.svg', 'sw.js', '_headers']) {
  if (!fs.existsSync(new URL('../' + file, import.meta.url))) gagal('File wajib tidak ditemukan: ' + file);
}

if (manifest.start_url !== './' || manifest.scope !== './') gagal('Manifest harus aman untuk subpath hosting.');
if (!sw.includes("'./manifest.webmanifest'") || !sw.includes("'./icon.svg'")) gagal('Aset PWA belum masuk cache service worker.');
if (!html.includes('navigator.mediaDevices?.getUserMedia') || !html.includes('new MediaRecorder')) gagal('Perekaman suara lintas browser belum terpasang.');
if (!html.includes("fetch('/api/transcribe'") || !transcribe.includes("language:'id'")) gagal('Transkripsi bahasa Indonesia melalui Cloudflare belum terpasang.');
if (!html.includes('aplikasi ini tidak menyimpan rekaman audio')) gagal('Pemberitahuan privasi input suara belum tersedia.');
if (!html.includes('setTimeout(() => akhiriSuaraAi(false), 20000)')) gagal('Batas durasi rekaman suara belum terpasang.');
if (!html.includes('for (let percobaan = 0; percobaan < 2; percobaan++)')) gagal('Retry sementara untuk permintaan AI belum terpasang.');
if (!headers.includes('microphone=(self)')) gagal('Permissions-Policy harus mengizinkan mikrofon untuk origin situs sendiri.');
if (headers.includes('microphone=()')) gagal('Permissions-Policy masih memblokir mikrofon untuk semua origin.');
if (!headers.includes('camera=(self)')) gagal('Permissions-Policy harus mengizinkan kamera untuk origin situs sendiri.');
if (!headers.includes('Cross-Origin-Opener-Policy: same-origin-allow-popups')) gagal('Header COOP harus same-origin-allow-popups agar popup login Google Drive (OAuth) tidak terputus.');
if (!headers.includes('X-Permitted-Cross-Domain-Policies')) gagal('Header X-Permitted-Cross-Domain-Policies harus ada.');
if (!headers.includes('upgrade-insecure-requests')) gagal('CSP harus menyertakan upgrade-insecure-requests.');
if (!headers.includes('frame-ancestors')) gagal('CSP harus menyertakan frame-ancestors.');
if (!headers.includes('interest-cohort')) gagal('Permissions-Policy harus menonaktifkan interest-cohort (FLoC).');
// Pastikan innerHTML tidak dipakai untuk konten dinamis dari API (kecuali SVG hardcoded)
if (/st\.innerHTML\s*=\s*statusKustom/.test(html)) gagal('Keamanan: innerHTML dengan statusKustom terdeteksi. Gunakan textContent atau replaceChildren.');
if (!html.includes("tesseract.js@5.1.1/dist/tesseract.min.js") || !html.includes("s.integrity = 'sha384-")) gagal('Keamanan: CDN Tesseract harus dipin versi dan memakai SRI integrity.');
if (!html.includes('window.regeneratorRuntime') || !headers.includes('https://storage.googleapis.com/tfjs-models/')) gagal('Pendeteksi barang cadangan akan diblokir CSP: perlu regeneratorRuntime dan alamat model di connect-src.');
if (!html.includes("s1.integrity = 'sha384-") || !html.includes("s2.integrity = 'sha384-")) gagal('Keamanan: CDN TensorFlow/COCO-SSD harus memakai SRI integrity.');

if (!process.exitCode) console.log(`OK: sintaks, ${ids.length} ID, referensi DOM, manifest, cache PWA, izin mikrofon, kamera, dan header keamanan valid.`);
