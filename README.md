# e-assessment — Platform Latihan Psikotes & Materi Bahasa Inggris

Aplikasi web full-stack untuk berlatih **psikotes seleksi kerja/magang** (Astra, Paragon, dan dapat diperluas ke BUMN/CPNS) serta **materi bahasa Inggris** (Kamus 1.000 Kata CEFR A1–C1, Flashcard Leitner 5 Kotak, dan Kuis Kosakata).

Dibangun dengan **Next.js 16 (App Router, Turbopack)**, **React 19**, **TypeScript 5 (strict)**, **Tailwind CSS 4**, dan **PostgreSQL (`pg` murni tanpa ORM)**.

---

## Fitur Utama

### 1. Latihan Psikotes (Publik, Tanpa Akun)
- **Dashboard Beranda (`/`):** Tema *Solid Cobalt*, *Focus Hero Banner* 3-status (Mulai / Lanjutkan / Tuntas), ringkasan progres lokal, dan katalog perusahaan 2-kolom.
- **Riwayat & Progres (`/riwayat`):** Pelacakan pengerjaan lokal di perangkat peserta (`localStorage`), filter kategori, dan tautan review hasil.
- **4 Ragam Subtes (`kind`):** `QUIZ` (Pilihan Ganda: `TEXT`, `IMAGE` SVG, `MEMORY` 5 detik, `SPEED` auto-advance), `PERSONALITY` (skala Likert 1–5), `PAULI` (Koran/hitung cepat), dan `DRAWING` (tugas menggambar).
- **Penilaian Server-Side & Pembahasan Rinci (`/result/[attemptId]`):** Kunci jawaban tidak pernah dikirim ke browser selama tes; pembahasan mendukung langkah pengerjaan (`steps`), alasan opsi salah (`wrongNotes`), dan `quickTip`.

### 2. Materi Bahasa Inggris (`/materi`)
- **Pusat Materi (`/materi`):** Ringkasan distribusi 5 kotak Leitner, persentase penguasaan per level CEFR (A1–C1), dan daftar topik (Kamus aktif; Verb 1-2-3, Grammar, Merangkai Kata segera hadir).
- **Kamus 1.000 Kata (`/materi/kamus`):** Filter chip CEFR A1–C1, filter jenis kata (`pos`), pencarian kata/arti, dan paginasi 50 kata/halaman.
- **Flashcard Leitner (`/materi/kamus/belajar`):** Pengulangan berjarak 5 kotak (`1, 2, 4, 8, 16` hari; salah reset ke kotak 1), antrean jatuh tempo + kata baru (batas dapat diatur), pintasan keyboard `Spasi` (balik), `1` (Tahu), `2` (Belum).
- **Kuis Kosakata (`/materi/kamus/kuis`):** 10 soal pilihan ganda otomatis (Inggris → Indonesia & Indonesia → Inggris) dengan pengecoh se-level & se-jenis kata, pintasan `1–4`, dan rekap jawaban salah.

### 3. CMS Admin (`/admin`)
- **Autentikasi Aman:** Cookie sesi `httpOnly` berbasis HMAC-SHA256, perbandingan password timing-safe, jeda gagal ~800 ms, dan **rate limit 5 percobaan gagal/menit per IP** (HTTP `429`).
- **Manajemen Paket & Subtes (`/admin`):** Metrik kelengkapan pembahasan rinci khusus subtes `QUIZ`, inline edit paket/subtes, ekspor JSON, dan hapus atomik aman.
- **Impor Aman 2-Fase (`/admin/import`):**
  - Mendukung file paket soal lengkap, file `pembahasanSaja: true`, dan unggah ulang JSON **Kamus Bahasa Inggris** (upsert by `no`).
  - Dry-run read-only dengan **canonical SHA-256 hash**, *skip rewrite* subtes identik, peringatan riwayat terdampak, spot-check pembahasan, dan gerbang server **HTTP 409 Conflict** (`?force=1`).
- **Audit Log (`/admin/audit`):** Pencatatan permanen di `import_audit_logs` dengan filter status/kategori dan ketahanan fail-safe `42P01`.

---

## Menjalankan Secara Lokal

Prasyarat: **Node.js 20.6+** dan **PostgreSQL** (lokal, Neon, atau Supabase).

```bash
npm install
cp .env.example .env.local   # isi DATABASE_URL dan ADMIN_PASSWORD (opsional: SESSION_SECRET)
npm run db:migrate           # menerapkan db/schema.sql (idempoten, aman diulang)
npm run db:import            # opsional: mengimpor paket awal di db/packs/*.json
npm run db:seed-english      # opsional: upsert kata bahasa Inggris dari db/english/*.json
npm run dev
```

### Perintah Pengembangan & Verifikasi

```bash
npm test                     # jalankan seluruh unit & guardrail test (tanpa butuh DATABASE_URL)
npx tsc --noEmit             # cek tipe TypeScript strict (src/ & scripts/)
npx eslint src scripts       # lint kode aplikasi & skrip CLI
npm run build                # production build Next.js 16 Turbopack
```

---

## Struktur Proyek (Domain-First)

```text
src/
├── types/                   # 100% definisi type/interface murni (assessment, admin, english)
├── lib/
│   ├── format.ts            # Formatter tanggal WIB & durasi (bersama client & server)
│   ├── architecture.test.ts # Guardrail otomatis batas layer & client/server
│   ├── db/pool.ts           # Koneksi PostgreSQL Pool (max 5 koneksi)
│   ├── client/              # Hook & localStorage browser ("use client": local-progress, anon-user)
│   ├── assessment/          # constants, scoring, dashboard, catalog.queries, attempt.queries + tests
│   ├── admin/               # auth, audit-log, queries, pack-schema, import-analysis, pack-import, explanation-pack + tests
│   └── english/             # constants, logic, queries + logic.test.ts
├── components/              # admin/, dashboard/, layout/, materi/, result/, test/, ui/
├── hooks/                   # useCountdown.ts
└── app/                     # Next.js App Router pages & API routes
```

---

## Deploy (Vercel + Neon / Supabase)

1. Push repositori ke GitHub (`.env.local` ter-ignore).
2. Buat database PostgreSQL di [Neon](https://neon.tech) atau Supabase dan salin `DATABASE_URL`.
3. Jalankan `npm run db:migrate` (dan `npm run db:seed-english` bila memakai fitur Kamus) sekali ke database target.
4. Hubungkan repositori di [Vercel](https://vercel.com), isi environment variable `DATABASE_URL` dan `ADMIN_PASSWORD` (opsional `SESSION_SECRET`).
5. Buka `/admin/import` untuk mengunggah paket soal, pembahasan, atau pembaruan kamus JSON.

---

## Dokumentasi Lengkap

- **[PROJECT.md](PROJECT.md)** — Buku pegangan teknis lengkap: arsitektur, pohon file, referensi API, skema DB, keamanan, dan guardrail.
- **[Software Requirements Specification (SRS).md](Software%20Requirements%20Specification%20(SRS).md)** — Kebutuhan fungsional, validasi, dan nonfungsional (v1.2).
- **[Product Requirements Document (PRD).md](Product%20Requirements%20Document%20(PRD).md)** — Masalah, persona, cakupan produk, dan peta jalan (v1.2).
- **[Functional Design Specification (FDS).md](Functional%20Design%20Specification%20(FDS).md)** — Rancangan halaman, API, logika bisnis, format JSON, dan pengujian (v1.2).
