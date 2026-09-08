# XERV Finance — Feedback & temuan masalah

Log masalah operasional / data / produk yang ditemukan saat audit, debug, atau review — plus saran fitur yang sebaiknya dibangun. Dokumen ini melengkapi [`IMPROVEMENT-PLAN.md`](./IMPROVEMENT-PLAN.md) (backlog fitur UI/roadmap); **feedback.md** fokus pada **temuan nyata dari buku/data** dan **guardrail** yang mencegah berulang.

**Pembaruan terakhir:** 2026-09-08 (BTN Jul Miliki + gap bank match tanpa PPh)

---

## Cara menambah entri

Setiap agent/dev menemukan masalah atau mengusulkan fitur:

1. Tambah baris di tabel **Temuan masalah** atau **Saran fitur** di bawah (jangan hapus histori kecuali sudah **superseded** oleh reset/re-import; ubah kolom **Status**).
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
| Excel import | **Freeze** untuk transaksi baru; legacy sudah di-migrate via `db:phase1` |
| Tutup periode | Buku hasil **import Excel**: partial close sudah di JURNAL (`Saldo Berjalan 2025` → Laba Berjalan) — **jangan** `--apply-close`. Year-close script/UI hanya untuk input **manual post-import** |
| Depresiasi | Stop posting bila **net book value = 0** (Komputer & Peralatan fully dep Aug 2026) |
| Rekonsiliasi bank | Saldo buku harus cocok rekening koran sebelum plug opening |

---

## Temuan masalah

| ID | Tanggal | Area | Masalah | Dampak | Perbaikan | Status |
|----|---------|------|---------|--------|-----------|--------|
| FB-2026-08-28-01 | 2026-08-28 | Reports / BS | TB/BS hanya filter `year = N` — saldo tutup tahun sebelumnya hilang | Neraca YTD palsu meski A=L+E | `getCumulativeBalances` + plug laba tahun lalu | **Done** (code) |
| FB-2026-08-28-06 | 2026-08-28 | Bank | Mutasi BTN Feb–Jun match buku; gap lama murni jurnal ganda (pre-reset) | — | `db:validate-excel` + rekening koran sebagai sumber kebenaran | **Done** |
| FB-2026-08-28-09 | 2026-08-28 | FA | Useful life implisit 8 bln — NBV Aug 2026 = 0 | Dep Sep+ over-state expense | Stop dep; info warning di BS | **Open** (ops) |
| FB-2026-08-28-10 | 2026-08-28 | Journals | Manual interbank BTN→BCA overlap excel — **bukan** duplicate aktif | Awalnya dicurigai −115jt | Net transfer benar; pertahankan jurnal interbank intentional | **Done** |
| FB-2026-08-28-11 | 2026-08-28 | Reports | Badge “Balanced” bisa menyesatkan saat data kotor | Ops percaya neraca utuh | Warning anomali di tab BS | **Done** (code) |
| FB-2026-08-28-12 | 2026-08-28 | P&L / Tax | PPh Final hanya plug di report, tidak di buku | Liability virtual | — | **Open** (F17) |
| FB-2026-08-28-13 | 2026-08-28 | Data / Import | JURNAL grouping split payroll / potongan gaji / Saldo Berjalan / cross-date TRSF | GL ≠ TB26/LK Jun | `scripts/import-xlsx.ts` `groupJurnalVouchers` 7-pass; 456 voucher, 0 unused | **Done** |
| FB-2026-08-28-14 | 2026-08-28 | Reports / BS | `getBalanceSheet` skip Laba Berjalan tapi plug PYE penuh — neraca off Rp 17,2jt | A ≠ L+E meski jurnal balance | `getAdjustedPriorYearUnclearedEarnings` (Saldo Berjalan 2025) | **Done** (code) |
| FB-2026-08-28-15 | 2026-08-28 | Data / Import | Duplikat INV/30092025/XRV Tome Ame (+Rp 50k piutang & penjualan) | TB26 Rp 2,5jt vs buku Rp 2,55jt | Hapus duplikat di file CFO; validasi toleransi 50k sementara | **Open** (data CFO) |
| FB-2026-08-28-16 | 2026-08-28 | Data / Import | `--apply-close` tidak untuk buku Excel — partial close via Saldo Berjalan | Double-close RE +Rp 17jt | `db:phase1` tanpa fix-bs; lihat kebijakan tutup periode | **Done** |
| FB-2026-09-08-01 | 2026-09-08 | Bank / Payment | `categorizeBankTransaction` → `recordPayment` **tanpa** `taxWithheld` | Match UI bank ke invoice yang dibayar net PPh → sisa piutang / status tetap BL | Bypass: `recordPayment` + PPh lalu set kategori bank manual (`lib/services/bank.ts`) | **Open** |
| FB-2026-09-08-02 | 2026-09-08 | Bank | Kategori `tax` tidak punya journal rule | Mutasi pajak bunga tidak masuk GL | Rule `tax` → `7200-99-0112` di `lib/bank-categories.ts` | **Fixed** |
| FB-2026-09-08-03 | 2026-09-08 | Bank / Loan | Pinjaman ke pihak luar (Vijay) dipaksa ke `staff_loan` → Piutang Karyawan | Campur piutang staff vs non-staff; sulit rekonsiliasi per orang | Butuh COA/kategori **Piutang lain** atau subledger | **Open** |
| FB-2026-09-08-04 | 2026-09-08 | Bank / Payroll | Tidak ada kategori bank → **Upah Harian** | Gaji Agus/Mirza di-bypass `other` + jurnal manual | Kategori `payroll`/`salary` auto-journal `5100-99-0115` | **Open** |

> **Dihapus (superseded Phase 1 reset):** FB-02 (year-close data), FB-03 (reclass pinjaman), FB-04 (plug BTN Feb), FB-05 (double Dr BTN), FB-07 (BIBIT→KAS), FB-08 (FA capitalize) — patch pada DB lama; buku saat ini dari re-import Excel CFO Jun 2026.

---

## Saran fitur (dari temuan audit)

Prioritas relatif terhadap pencegahan masalah yang sudah terjadi.

### P0 — cegah berulang

| ID | Saran | Pemicu (FB-…) | Relasi plan | Status |
|----|-------|---------------|-------------|--------|
| FS-2026-08-28-01 | **Bank vs book reconcile** — upload rekening koran, bandingkan saldo akhir vs buku per rekening | FB-06 | F16, U9 | **Backlog** (script `db:validate-excel` partial) |
| FS-2026-08-28-02 | **Anti double-journal** — blok/warning jika Dr bank sama (date+amount+COA) dari `invoice_payment` + `bank_txn`/excel | FB-06 | — | **Backlog** |
| FS-2026-08-28-03 | **Year-close UI** — tutup P&L ke Laba Ditahan (ganti script `--apply-close`; skip untuk buku Excel) | FB-16 | — | **Backlog** |
| FS-2026-08-28-04 | **Toast/error surface** saat auto-journal gagal (payment, bank categorize, invoice issue) | — | F3, U4 | **Backlog** |
| FS-2026-09-08-01 | **Bank match + PPh** — field `taxWithheld` (atau auto 2%) saat categorize `invoice_payment` | FB-2026-09-08-01 | — | **Backlog** |
| FS-2026-09-08-02 | **Piutang non-staff / loan register** — COA + kategori terpisah dari Piutang Karyawan | FB-2026-09-08-03 | — | **Backlog** |
| FS-2026-09-08-03 | **Bank category payroll** → Upah Harian (+ opsi potong piutang tanpa mutasi kas) | FB-2026-09-08-04 | — | **Backlog** |

### P1 — ops lebih rapi

| ID | Saran | Pemicu (FB-…) | Relasi plan | Status |
|----|-------|---------------|-------------|--------|
| FS-2026-08-28-05 | **Opening balance wizard** — plug hanya setelah match statement | FB-06 | — | **Backlog** |
| FS-2026-08-28-06 | **FA register** — cost, tarif/bulan, useful life, auto-stop dep | FB-09 | — | **Backlog** |
| FS-2026-08-28-07 | **Period soft-lock** — bulan sudah direconcile tidak bisa edit sembarangan | — | F20 | **Backlog** |
| FS-2026-08-28-08 | **Upload rekening koran** di UI Bank (selain paste CSV) | FB-06 | F16 | **Backlog** |

### P2 — later

| ID | Saran | Catatan | Relasi plan | Status |
|----|-------|---------|-------------|--------|
| FS-2026-08-28-09 | Post **PPh Final** sebagai jurnal | Liability nyata di buku | F17 | **Backlog** |
| FS-2026-08-28-10 | **GL inquiry** per akun | Drill TB → lines | F22 | **Done** (UI); MCP `get_general_ledger` 2026-09-08 |
| FS-2026-08-28-11 | Budget OPEX fix vs variable | Perencanaan, **bukan** fix accounting core | — | **Deferred** |

---

## Script & perbaikan data (referensi)

| Script / flag | Fungsi |
|---------------|--------|
| `npm run db:phase1` | **Utama:** reset → seed → import Excel → validate Jun 2026 |
| `npm run db:validate-excel` | Bandingkan GL vs TB26/LK-XERV26 Jun + BTN rekening koran |
| `npm run db:reset -- --confirm` | Wipe transaksional untuk re-import Excel CFO |
| `npm run db:import` | Import sheet COA, Detail, JURNAL dari `docs/sources/` |
| `npm run db:fix-bs` | Audit BS + BTN vs statement + Kas + FA |
| `--apply-close` | Year-close P&L → Laba Ditahan (**bukan** buku hasil Excel import) |
| `--apply-reclass-loans` | Piutang Lain → Hutang Pinjaman (legacy DB) |
| `--apply-btn-reconcile` | Reverse duplicate excel vs invoice_payment (legacy DB) |
| `--apply-kas-bibit` | BIBIT → BCA (legacy DB) |
| `--apply-fa-capitalize` | Cost FA Komputer = accum dep (legacy DB) |

Kode terkait: `lib/services/journals.ts` (BS kumulatif, Laba Berjalan adjustment), `scripts/import-xlsx.ts`, `scripts/validate-excel.ts`.

---

## Yang **tidak** perlu (dari diskusi)

- Framework **OPEX fix/variable** — tidak mencegah double journal / salah COA
- Hapus massal legacy excel — cukup freeze input baru
- Reverse manual interbank BTN→BCA tanpa analisis — sudah diverifikasi net-nya benar
- Re-apply patch legacy (`--apply-close`, `--apply-btn-reconcile`, dll.) pada buku post `db:phase1`

---

## Changelog dokumen

| Tanggal | Perubahan |
|---------|-----------|
| 2026-08-28 | Cleanup: hapus FB-02–05, 07–08 (superseded reset); status **Done** untuk item selesai; kebijakan tutup periode Excel |
| 2026-08-28 | Phase 1 **Verified** Jun 2026: 456 jurnal, BS balanced, BTN match rekening koran; FB-13/14 fixed; gap 50k Tome Ame (FB-15) |
| 2026-09-08 | BTN Jul full; BCA Jul poin 1–4 (interbank/MR/cogs/upah/staff_loan/Vijay/gaji Herlangga potong piutang); FB/FS piutang non-staff + payroll |
| 2026-09-08 | MCP 1.1: `get_general_ledger`, `list_accounts`, `get_balance_sheet`, `list_journals` filtered; Hermes skill/SOUL |
