# XERV Finance — Feedback & temuan masalah

Log masalah operasional / data / produk yang ditemukan saat audit, debug, atau review — plus saran fitur yang sebaiknya dibangun. Dokumen ini melengkapi [`IMPROVEMENT-PLAN.md`](./IMPROVEMENT-PLAN.md) (backlog fitur UI/roadmap); **feedback.md** fokus pada **temuan nyata dari buku/data** dan **guardrail** yang mencegah berulang.

**Pembaruan terakhir:** 2026-08-28 (audit balance sheet + rekening koran BTN)

---

## Cara menambah entri

Setiap agent/dev menemukan masalah atau mengusulkan fitur:

1. Tambah baris di tabel **Temuan masalah** atau **Saran fitur** di bawah (jangan hapus histori; ubah kolom **Status**).
2. Gunakan ID: `FB-YYYY-MM-DD-NN` (contoh `FB-2026-08-28-01`).
3. Link ke file/kode/jurnal bila ada (`lib/...`, `scripts/...`, ref jurnal).
4. Jika fitur sudah ada di IMPROVEMENT-PLAN, tulis ID plan (F1, F16, …) di kolom **Relasi plan**.

---

## Kebijakan ops (disepakati dari audit)

| Aturan | Detail |
|--------|--------|
| Satu jalur pembayaran | **Bank categorize `invoice_payment`** *atau* record payment di invoice — **jangan keduanya** untuk mutasi yang sama |
| Interbank | Utamakan **`bank_txn` + kategori `interbank`**; jurnal manual hanya koreksi |
| Kas fisik | Tidak dipakai — bank account **KAS inactive** |
| Excel import | **Freeze** untuk transaksi baru; legacy sudah di-migrate |
| Tutup periode | Year-close ke Laba Ditahan sebelum buka tahun baru |
| Depresiasi | Stop posting bila **net book value = 0** (Komputer & Peralatan fully dep Aug 2026) |
| Rekonsiliasi bank | Saldo buku harus cocok rekening koran sebelum plug opening |

---

## Temuan masalah

| ID | Tanggal | Area | Masalah | Dampak | Perbaikan | Status |
|----|---------|------|---------|--------|-----------|--------|
| FB-2026-08-28-01 | 2026-08-28 | Reports / BS | TB/BS hanya filter `year = N` — saldo tutup tahun sebelumnya hilang | Neraca YTD palsu meski A=L+E | `getCumulativeBalances` + plug laba tahun lalu | **Fixed** (code) |
| FB-2026-08-28-02 | 2026-08-28 | Data | P&L 2025 belum ditutup ke Laba Ditahan | Gap neraca ~Rp 18,6jt | Jurnal `YEAR-CLOSE-2025` via `npm run db:fix-bs -- --apply-close` | **Fixed** (data) |
| FB-2026-08-28-03 | 2026-08-28 | Data / COA | Piutang Lain dipakai untuk “external loan” (kredit) | Aset kredit, bukan utang | Reclass ke `2100-99-0230` Hutang Pinjaman + mapping `external_loan` | **Fixed** (data+code) |
| FB-2026-08-28-04 | 2026-08-28 | Data | Plug BTN 27 Feb (Dr Opening / Cr Bank 132,4jt) — opening Feb-28 match statement tapi plug berisiko | Saldo BTN misleading tanpa konteks | **Review manual** — jangan reverse tanpa cocok statement | **Open** (ops) |
| FB-2026-08-28-05 | 2026-08-28 | Data | Double Dr BTN: `excel_jurnal` + `invoice_payment` (5 Jun 2026, INV/04062026/XRV 9,9jt) | Buku BTN +9,9jt vs rekening koran | Reverse excel; keep invoice_payment (`--apply-btn-reconcile`) | **Fixed** (data) |
| FB-2026-08-28-06 | 2026-08-28 | Bank | 91 mutasi BTN Feb–Aug match DB; gap murni dari jurnal ganda (bukan mutasi hilang) | — | Validasi rekening koran sebagai sumber kebenaran | **Verified** |
| FB-2026-08-28-07 | 2026-08-28 | Data / Kas | Jurnal BIBIT Sep 2025 salah alokasi ke Kas Tunai | Kas −Rp 3,1jt | Reverse + repost ke BCA; KAS inactive (`--apply-kas-bibit`) | **Fixed** (data) |
| FB-2026-08-28-08 | 2026-08-28 | FA | Depresiasi 8×292.323 tanpa cost aset kotor | Accum dep “mengambang” di BS | Capitalize `FA-CAPITALIZE-KOMPUTER` (`--apply-fa-capitalize`) | **Fixed** (data) |
| FB-2026-08-28-09 | 2026-08-28 | FA | Useful life implisit 8 bln — NBV Aug 2026 = 0 | Dep Sep+ over-state expense | Stop dep; info warning di BS | **Open** (ops) |
| FB-2026-08-28-10 | 2026-08-28 | Journals | Manual interbank BTN→BCA (7 jurnal) overlap dengan excel reverse — **bukan** duplicate aktif setelah audit | Awalnya dicurigai −115jt | Tetap pertahankan; net transfer sudah benar | **Verified** |
| FB-2026-08-28-11 | 2026-08-28 | Reports | Badge “Balanced” bisa menyesatkan saat data kotor | Ops percaya neraca utuh | Warning anomali di tab BS | **Fixed** (code) |
| FB-2026-08-28-12 | 2026-08-28 | P&L / Tax | PPh Final hanya plug di report, tidak di buku | Liability virtual | — | **Open** (F17) |
| FB-2026-08-28-13 | 2026-08-28 | Data / Import | Phase 1 reset+import: JURNAL grouping split payroll (ref Dr per karyawan vs Cr bank) — BCA/Piutang Karyawan salah sebelum fix | GL ≠ TB26/LK Jun | `scripts/import-xlsx.ts` `groupJurnalVouchers` 3-pass; `npm run db:reset`, `db:validate-excel` | **Open** |

---

## Saran fitur (dari temuan audit)

Prioritas relatif terhadap pencegahan masalah yang sudah terjadi.

### P0 — cegah berulang

| ID | Saran | Pemicu (FB-…) | Relasi plan | Status |
|----|-------|---------------|-------------|--------|
| FS-2026-08-28-01 | **Bank vs book reconcile** — upload rekening koran, bandingkan saldo akhir vs buku per rekening | FB-05, FB-06 | F16, U9 | **Backlog** |
| FS-2026-08-28-02 | **Anti double-journal** — blok/warning jika Dr bank sama (date+amount+COA) dari `invoice_payment` + `bank_txn`/excel | FB-05 | — | **Backlog** |
| FS-2026-08-28-03 | **Year-close UI** — tutup P&L ke Laba Ditahan (ganti script `--apply-close`) | FB-02 | — | **Backlog** |
| FS-2026-08-28-04 | **Toast/error surface** saat auto-journal gagal (payment, bank categorize, invoice issue) | — | F3, U4 | **Backlog** |

### P1 — ops lebih rapi

| ID | Saran | Pemicu (FB-…) | Relasi plan | Status |
|----|-------|---------------|-------------|--------|
| FS-2026-08-28-05 | **Opening balance wizard** — plug hanya setelah match statement | FB-04 | — | **Backlog** |
| FS-2026-08-28-06 | **FA register** — cost, tarif/bulan, useful life, auto-stop dep | FB-08, FB-09 | — | **Backlog** |
| FS-2026-08-28-07 | **Period soft-lock** — bulan sudah direconcile tidak bisa edit sembarangan | — | F20 | **Backlog** |
| FS-2026-08-28-08 | **Upload rekening koran** di UI Bank (selain paste CSV) | FB-06 | F16 | **Backlog** |

### P2 — later

| ID | Saran | Catatan | Relasi plan | Status |
|----|-------|---------|-------------|--------|
| FS-2026-08-28-09 | Post **PPh Final** sebagai jurnal | Liability nyata di buku | F17 | **Backlog** |
| FS-2026-08-28-10 | **GL inquiry** per akun | Drill TB → lines | F22 | **Backlog** |
| FS-2026-08-28-11 | Budget OPEX fix vs variable | Perencanaan, **bukan** fix accounting core | — | **Deferred** |

---

## Script & perbaikan data (referensi)

| Script / flag | Fungsi |
|---------------|--------|
| `npm run db:fix-bs` | Audit BS + BTN vs statement + Kas + FA |
| `--apply-close` | Year-close P&L → Laba Ditahan |
| `--apply-reclass-loans` | Piutang Lain → Hutang Pinjaman |
| `--apply-btn-reconcile` | Reverse duplicate excel vs invoice_payment (BTN) |
| `--apply-kas-bibit` | BIBIT → BCA, nonaktifkan KAS |
| `--apply-fa-capitalize` | Cost FA Komputer = accum dep |
| `npm run db:reset -- --confirm` | Wipe transaksional untuk re-import Excel CFO |
| `npm run db:validate-excel` | Bandingkan GL vs TB26/LK-XERV26 Jun + BTN rekening koran |
| `npm run db:phase1` | Reset → seed → import → validate |

Kode terkait: `lib/services/journals.ts` (BS kumulatif, warnings), `lib/bank-categories.ts` (`external_loan` → Hutang Pinjaman), `scripts/fix-balance-sheet.ts`.

---

## Yang **tidak** perlu (dari diskusi)

- Framework **OPEX fix/variable** — tidak mencegah double journal / salah COA
- Hapus massal legacy excel — cukup freeze input baru
- Reverse manual interbank BTN→BCA tanpa analisis — sudah diverifikasi net-nya benar

---

## Changelog dokumen

| Tanggal | Perubahan |
|---------|-----------|
| 2026-08-28 | Phase 1 reset+import; FB-13 JURNAL payroll grouping; scripts reset/validate-excel |
