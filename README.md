# Palu Music & Youth Fest API — Kelompok 8

Proyek Final Project Mata Kuliah Rekayasa API (Evaluasi Sub-CPMK 5), Universitas Tadulako.
API manajemen acara konser/festival musik lokal Kota Palu dan pemesanan tiket berbasis **Node.js native `http`** (tanpa web framework) dengan dukungan **RESTful API (`/v1` & `/v2`)**, **GraphQL (`/graphql`)**, **Keamanan (API Key + JWT + RBAC)**, **Integrasi 2 Public API**, serta **Dokumentasi OpenAPI 3.0.3**.

## Anggota Kelompok 8
1. Adhysti Putri (F5512510017)
2. Mohammad Rizky Laudjeng (F5512510019)
3. Teodorus Dwi Putra Sarungu (F5512510029)
4. Retno Resya Dharma Putri Mambuhu (F5512520038)
5. Fardan Yudhistira (F5512520080)

## Cara Menjalankan Proyek

1. **Install dependensi (`graphql`):**
   ```bash
   npm install
   ```

2. **Buat file `.env` dari `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   Isi `TOKEN_SECRET` dengan string rahasia panjang.

3. **Generate data user & API key lokal (tidak ikut di-commit ke Git):**
   ```bash
   npm run setup
   ```
   Perintah ini akan membuat `data/users.json` (dengan password ter-hash `scrypt`) dan `data/api-keys.json`.

4. **Jalankan server:**
   ```bash
   npm start
   ```
   Atau dengan auto-reload:
   ```bash
   npm run dev
   ```

5. **Jalankan client console (di terminal terpisah):**
   ```bash
   npm run client
   ```

## Versi API yang Aktif
- **`/v2`** (Aktif): Mendukung CRUD `events` dan `tickets`, serta pengayaan lokasi (Nominatim OpenStreetMap) dan prakiraan cuaca (Open-Meteo).
- **`/v1`** (*Deprecated*): Tetap melayani `GET /v1/events` dan `GET /v1/events/:id` dengan format lama dan mengirim header `Sunset: Wed, 30 Jun 2027 00:00:00 GMT`.
