# ASTRO 2026 Buzzer — Sistem Bel Real-Time Cerdas Cermat

Aplikasi sistem bel lomba cerdas cermat real-time berlatar tema **Frutiger Aero (Modern Sky & Gloss)** yang dirancang khusus untuk ajang **ASTRO 2026** (BEM Sekolah Tinggi Teknologi Terpadu Nurul Fikri). 

Aplikasi ini berjalan dalam satu domain utama dengan routing subpath:
**`https://astro.nurulfikri.ac.id/buzzer`**

---

## 🌟 Fitur Utama

1. **Arena Peserta (`/buzzer`)**:
   - Pendaftaran nama peserta dan pemilihan warna penanda tim (atau memilih tim resmi jika daftar tim sudah dibuat oleh juri).
   - Tombol bel tactile 3D dome dengan status dinamis (`MENUNGGU SOAL`, `SIAP / BEREBUT BEL`, `BEL SUDAH DITEKAN`).
   - Haptic feedback (getaran smartphone peserta) saat bel ditekan.
   - Papan skor live dan kartu aturan poin pertandingan yang disinkronkan otomatis dari juri.

2. **Panel Juri (`/buzzer/host`)**:
   - **Autentikasi PIN Juri**: Dilengkapi login PIN aman anti brute-force dan sesi token tersimpan.
   - **Kontrol Pertandingan**: Buka bel (Start / Space), Kunci bel (K), Reset antrean (Enter), Reset ronde (R).
   - **Penilaian & Papan Skor**: Tombol Benar (T) dan Salah (L) langsung pada antrean peserta dengan perhitungan poin otomatis (`pointsCorrect` dan `pointsWrong`).
   - **Soundboard & Countdown Timer**: Pemicu suara Benar/Salah dan hitung mundur waktu menjawab (3s, 5s, 10s, 15s).
   - **QR Code Akses Peserta**: QR Code otomatis untuk mempermudah scan smartphone peserta.

3. **Layar Panggung / Proyektor (`/buzzer/projector`)**:
   - Tampilan panggung resolusi tinggi dengan visual Frutiger Aero (awan, kaca glossy, gelembung).
   - Spotlight pemenang bel tercepat (#1) beserta selisih waktu milidetik runner-up (#2 dan #3).
   - Papan skor interaktif dengan animasi peringkat dan floating indicator poin (+/-).
   - Bar hitung mundur waktu menjawab dengan visual bar dan sound tick detik.

---

## 🏗 Arsitektur & Routing

Aplikasi ini mendukung hosting mandiri (root `/`) maupun hosting subpath (`/buzzer`) di balik reverse proxy **Traefik / Dokploy** dan **Cloudflare**:

- **Subpath Support**: Otomatis mendeteksi prefix `/buzzer` pada Express router, injeksi `<base href="/buzzer/">`, dan koneksi WebSocket client.
- **Dual Socket.IO Transport**: Melayani koneksi WebSocket di `/socket.io` dan `/buzzer/socket.io` secara simultan tanpa konflik.
- **Persistensi Data**: Papan skor dan pengaturan disimpan di `data/scoreboard.json` sehingga tidak hilang saat container restart.

---

## ⚙️ Variabel Lingkungan (Environment Variables)

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `PORT` | `3001` | Port listen server Node.js |
| `HOST_PIN` | *(Acak 6-digit)* | PIN untuk otorisasi panel juri & kontrol pertandingan |
| `DATA_DIR` | `./data` | Direktori penyimpanan file `scoreboard.json` |
| `PUBLIC_URL` | *Otomatis* | URL publik untuk QR code peserta (default: `https://astro.nurulfikri.ac.id/buzzer`) |
| `HOST_IP` | *Otomatis* | Override deteksi IP lokal jika dijalankan di jaringan Wi-Fi LAN |

---

## 🚀 Panduan Menjalankan

### 1. Menjalankan Secara Lokal

```bash
# Clone repository
git clone https://github.com/raffayuda/buzzer-astro.git
cd buzzer-astro

# Install dependensi
npm install

# Jalankan server
npm start
```

Akses di browser:
- Peserta: `http://localhost:3001` (atau `http://localhost:3001/buzzer`)
- Juri: `http://localhost:3001/host` (atau `http://localhost:3001/buzzer/host`)
- Proyektor: `http://localhost:3001/projector` (atau `http://localhost:3001/buzzer/projector`)

### 2. Menjalankan dengan Docker

```bash
# Build Docker image
docker build -t buzzer-astro .

# Jalankan container
docker run -d -p 3001:3001 -e HOST_PIN="123456" --name buzzer buzzer-astro
```

### 3. Deploy di Dokploy

Aplikasi ini terhubung langsung ke GitHub Container Registry (`ghcr.io/raffayuda/buzzer-astro:latest`):
1. **Provider**: Docker image `ghcr.io/raffayuda/buzzer-astro:latest`
2. **Domain**:
   - Host: `astro.nurulfikri.ac.id`
   - Path: `/buzzer`
   - Port: `3001`
   - Strip Path: `false`
3. Traefik secara otomatis merutekan semua request `astro.nurulfikri.ac.id/buzzer/*` ke container buzzer port `3001`.

---

## 📄 Lisensi

Dikembangkan untuk kebutuhan **ASTRO 2026** — BEM STT Terpadu Nurul Fikri.
