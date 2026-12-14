# XERV Finance — Feedback & temuan masalah

Log masalah operasional / data / produk yang ditemukan saat audit, debug, atau review — plus saran fitur yang sebaiknya dibangun. Dokumen ini melengkapi [`IMPROVEMENT-PLAN.md`](./IMPROVEMENT-PLAN.md) (backlog fitur UI/roadmap); **feedback.md** fokus pada **temuan nyata dari buku/data** dan **guardrail** yang mencegah berulang.

**Pembaruan terakhir:** 2026-12-14 (C2 review queue + C3 MCP v2, kode)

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
| Gaji Herlangga | **Rp 1.000.000/bulan** — tidak cair; Dr Upah Harian `5100-99-0115` / Cr Piutang Karyawan `1100-99-0131` (ref `UPAH-YYYY-MM-HERLANGGA`) |
| IDCloudHost | Mutasi tanpa keterangan **`249`** = top-up server → `tools`. Ada nomor invoice di ket = bayar invoice (tetap `tools`) |
| Vijay | Pelunasan masuk BCA = `staff_loan` CR (mengurangi piutang Herlangga) |
| Upwork via Xerv | Pencairan ke Herlangga = `external_loan` (bukan hutang staff); mirror inbound PayPal/Flip di BTN |
| Period lock | Setelah buku bulan cocok rekening koran, isi **Period locked through** di Settings. Jurnal/payment/categorize bertanggal ≤ tanggal itu ditolak; koreksi = geser tanggal kunci dulu |
| Bagi hasil usaha | Bukan cogs — Dr Laba Ditahan `3100-99-0220` / Cr bank; kategori `other` + jurnal manual |
| Bank rules | Rule hanya **mengusulkan** kategori (`proposed_*`); posting tetap Save manual. `auto_post` hanya untuk yang 100% pasti (fee/interest/tax) dan baru jalan setelah ≥3 approval. Seed rule: **dry-run dulu**, cek kolom `matched`/`agree`, baru `--apply`. Jangan bikin script `post-*.ts` per bulan lagi — tambah/ubah rule |
| Claude hanya mengusulkan | Claude (MCP `xerv-finance` v2) **tidak** memposting jurnal dan tidak punya tool approve. Semua usulan (kategori, jurnal, rule) disetujui user di `/dashboard/review`; alasan reject tersimpan dan terlihat lewat `list_proposals status=rejected`. Tool tulis/hapus lama (`record_payment`, `create_journal`, `void_invoice`, dll.) dihapus |
| Impor mutasi | Impor lewat `import_statement` atau `npm run stmt:dryrun -- <file>` dulu; cek `balanceCheck` (opening + kredit − debit = closing, toleransi Rp 10). File dengan baris tak terbaca atau bertanggal ≤ `locked_through` ditolak utuh |
| Interbank BTN→BCA | Leg BTN (DB) = `interbank` (posting 2 sisi); leg BCA (CR) = `transfer` (tanpa jurnal). Rule BCA CR **jangan** `interbank` — double-journal |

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
| FB-2026-08-28-16 | 2026-08-28 | Data / Import | `scripts/parse-statement-dryrun.ts <file…>` (`npm run stmt:dryrun`) | Uji parser `lib/statements` pada file mutasi lokal: hanya cetak format, jumlah baris, total debit/kredit, saldo awal/akhir, `balanceCheck` dan jumlah error per file (`#N`, tanpa nama file/deskripsi). Tanpa akses DB |
| `--apply-close` tidak untuk buku Excel — partial close via Saldo Berjalan | Double-close RE +Rp 17jt | `db:phase1` tanpa fix-bs; lihat kebijakan tutup periode | **Done** |
| FB-2026-09-08-01 | 2026-09-08 | Bank / Payment | `categorizeBankTransaction` → `recordPayment` **tanpa** `taxWithheld` | Match UI bank ke invoice yang dibayar net PPh → sisa piutang / status tetap BL | Bypass: `recordPayment` + PPh lalu set kategori bank manual (`lib/services/bank.ts`) | **Fixed** (code 2026-12-14): `taxWithheld` di `categorizeBankTransaction` + field PPh di `components/bank-txn-row.tsx`, prefill 2% (`lib/withholding.ts`) |
| FB-2026-09-08-02 | 2026-09-08 | Bank | Kategori `tax` tidak punya journal rule | Mutasi pajak bunga tidak masuk GL | Rule `tax` → `7200-99-0112` di `lib/bank-categories.ts` | **Fixed** |
| FB-2026-09-08-03 | 2026-09-08 | Bank / Loan | Pinjaman ke pihak luar (Vijay) dipaksa ke `staff_loan` → Piutang Karyawan | Campur piutang staff vs non-staff; sulit rekonsiliasi per orang | Butuh COA/kategori **Piutang lain** atau subledger | **Closed (lunas, by design 2026-12-14): pinjaman Vijay diakui sebagai piutang ke Herlangga (Herlangga pinjam dari Xerv, pinjamkan ke Vijay secara pribadi); tiap pembayaran Vijay = Herlangga bayar Piutang Karyawan. Lunas, saldo 0, tidak ada transaksi lagi.** |
| FB-2026-09-08-04 | 2026-09-08 | Bank / Payroll | Tidak ada kategori bank → **Upah Harian** | Gaji Agus/Mirza di-bypass `other` + jurnal manual | Kategori `payroll`/`salary` auto-journal `5100-99-0115` | **Fixed** (code 2026-12-14; **butuh** `db/migrations/2026-12-14-bank-category-payroll.sql` sebelum dipakai) |
| FB-2026-12-13-01 | 2026-12-13 | Bank / BTN | Mutasi `Pajak (PPh bunga)` 31 Jul 2026 sudah kategori `tax` (Rp 904) tapi tidak ada jurnal | Buku BTN 31 Jul Rp 24.304.401 vs rekening koran Rp 24.303.497,18 (selisih Rp 903,82). Sisa 8 sen = pembulatan `toRupiah` | Post Dr `7200-99-0112` / Cr `1100-99-0112` Rp 904 via `scripts/post-btn-aug-nov-2026.ts` | **Fixed** |
| FB-2026-12-13-02 | 2026-12-13 | AR / Miliki | `INV/07102026/XRV` PDF grand total Rp 17.850.000; mutasi 3 Nov 2026 Rp 17.081.400 keterangan "Revis" | Memakai PDF membuat piutang sisa Rp 420.000 | Invoice Rp 17.430.000 + PPh 348.600; lunas via script Aug–Nov | **Fixed** |
| FB-2026-12-13-03 | 2026-12-13 | Bank / BTN | Pencatatan BTN Aug–Nov 2026 | 82 mutasi + 11 invoice | `scripts/post-btn-aug-nov-2026.ts --apply`. Buku Jul 31 match stmt; Nov 30 book Rp 22.236.738 vs stmt ~22.236.736 (pembulatan). `INV/20112026` BL (bayar 1 Des). PayPal/Fliptech → `external_loan` | **Fixed** |
| FB-2026-12-14-01 | 2026-12-14 | Bank / BTN | Pencatatan BTN Des 1–10 2026 | 10 mutasi; INV/20112026 + INV/05122026 lunas | `scripts/post-btn-dec-2026.ts --apply`. Buku Dec 10 Rp 24.348.365 vs stmt ~24.348.363 | **Fixed** |
| FB-2026-12-14-02 | 2026-12-14 | Bank / BCA | Pencatatan BCA Aug 2026 + koreksi BTN sepatu | 48 mutasi; fee MR potong piutang; gaji `other`+UPAH | `scripts/post-bca-aug-2026.ts --apply`. BTN 17 Agu 909.040 `tools`→`staff_loan`; `MR-FEE-2026-08-10-HERLANGGA-POTONG` Dr cogs / Cr piutang 2.356.000; UPAH Agus 600k + Mirza 300k. Buku Aug 31 Rp 1.678.373 vs stmt ~1.678.376 | **Fixed** |
| FB-2026-12-14-03 | 2026-12-14 | Payroll | Gaji Herlangga Rp 1jt/bln belum dibukukan Aug–Des (hanya Jul) | Beban upah understated; piutang overstated | `scripts/post-herlangga-salary-potong.ts --apply`: Aug–Des Dr `5100-99-0115` / Cr `1100-99-0131` tiap akhir bulan. Juli sudah `UPAH-2026-07-HERLANGGA` | **Fixed** |
| FB-2026-12-14-04 | 2026-12-14 | Bank / BCA | Pencatatan BCA Sep 2026 | 65 mutasi; Upwork/Vijay/Mirza return fee; IDCloud rule | `scripts/post-bca-sep-2026.ts --apply`. Upwork 562.577 `external_loan`; Vijay 2,25jt `staff_loan` CR; Mirza CR 225k → `MR-FEE-RETURN-2026-09-21-MIRZA-225000` Dr BCA / Cr cogs; 150k Herlangga = meals reimbursement; gaji Agus/Mirza skip (cair bln berikutnya). Gaji Herlangga Sep sudah `UPAH-2026-09-HERLANGGA` (1jt potong piutang, tidak cair). Buku Sep 30 Rp 6.945.434 vs stmt ~6.945.437 | **Fixed** |
| FB-2026-12-14-05 | 2026-12-14 | Bank / BCA | Pencatatan BCA Okt 2026 | 39 mutasi; gaji Sep cair 1 Okt; whoosh/Vijay | `scripts/post-bca-oct-2026.ts --apply`. UPAH Agus 600k + Mirza 300k (1 Okt); whoosh 2jt `staff_loan` CR; Vijay 250k CR + ongkos 447.2k `cogs`; David marketing 2jt `cogs`. Buku Okt 31 Rp 176.484 vs stmt ~176.487 | **Fixed** |
| FB-2026-12-14-06 | 2026-12-14 | Bank / BCA | Pencatatan BCA Nov 2026 | 35 mutasi; bagi hasil ≠ cogs | `scripts/post-bca-nov-2026.ts --apply`. Meta ads `promo`; bagi hasil Agus/Mirza/Herlangga `other` + Dr Laba Ditahan `3100-99-0220` / Cr BCA (BAGI-HASIL-2026-11-24-*); UPAH Agus/Mirza 1 Nov. Buku Nov 30 Rp 2.861.885 vs stmt ~2.861.888 | **Fixed** |
| FB-2026-12-14-07 | 2026-12-14 | Bank / Rules | Tiap bulan dibukukan lewat script `post-*.ts` dengan mapping di-hardcode; tidak ada rule engine, jadi tiap import mutasi harus dikategorikan ulang dari nol | Mahal (token + waktu); mapping tersebar di 5 script | C1: tabel `bank_rules`, `applyBankRules` (`lib/services/bank-rules.ts`, dipanggil dari `importBankTransactions`), halaman `/dashboard/bank/rules`, seed `scripts/seed-bank-rules.ts`. Kolom `proposed_*` ditambah di `bank_transactions` | **Fixed** (code 2026-12-14; **butuh** `db/migrations/2026-12-14-bank-rules.sql` — query bank gagal sebelum migration jalan; seed belum di-`--apply`) |
| FB-2026-12-14-08 | 2026-12-14 | Bank / Rules / Interbank | Spec C1 "Transfer BCA↔BTN → `interbank`" bila diterapkan di **kedua** leg akan double-journal: `interbank` memposting dua sisi (BTN→BCA) dan leg BCA CR di script lama sengaja `transfer` | Jurnal kas BCA/BTN ganda kalau proposal di-approve | Seed: BTN DB → `interbank`, BCA CR `ELANG SENANG SEJAH` → `transfer`. Pola deskripsi leg BTN **belum terverifikasi** dari data — cek angka `matched` di dry-run | **Fixed** (seed); verifikasi pola BTN **Open** |
| FB-2026-12-14-09 | 2026-12-14 | Agent / Keamanan | MCP v1 mengekspos tool tulis langsung (`record_payment`, `create_journal`, `void_invoice`, `delete_payment`, `reverse_journal`, `categorize_bank_transaction`, dll.) + REST `/api/agent/*` dengan `AGENT_API_KEY` yang sama | Kebocoran/prompt-injection pada agent bisa memposting atau menghapus jurnal tanpa review manusia | C3: MCP `xerv-finance` v2 (`app/api/mcp/route.ts`, `lib/mcp/`) hanya baca + usulan; `app/api/agent/*` dan `lib/agent/http.ts` dihapus | **Fixed** (code 2026-12-14) |
| FB-2026-12-14-10 | 2026-12-14 | Bank / Review | Usulan (rule C1, agent) tidak punya tempat approve terpusat; reject tidak menyimpan alasan, jadi agent bisa mengusulkan hal yang sama berulang | Usulan hanya terlihat per baris di Queue Bank; jurnal/rule usulan tidak ada | C2: `/dashboard/review` (Approve / Edit / Reject / Approve all), tabel `journal_proposals`, `bank_rules.status`, kolom `reject_reason`/`rejected_category`/`proposed_tax_withheld` di `bank_transactions`; badge hitungan di nav (`lib/services/review.ts`, `lib/actions/review.ts`) | **Fixed** (code 2026-12-14; **butuh** `db/migrations/2026-12-14-review-proposals.sql` — layout dashboard menghitung usulan di tiap halaman, jadi dashboard gagal sebelum migration jalan) |
| FB-2026-12-14-11 | 2026-12-14 | Bank / Import | Parser mutasi hanya paste CSV generik; `toRupiah` mengubah NaN jadi 0 diam-diam sehingga baris rusak bisa lolos sebagai Rp 0 | Saldo bergeser tanpa error | `lib/statements/` (BCA KlikBCA CSV, BTN XLSX) dengan `parseIdrAmount` yang melempar error, `balanceCheck`, dan dedupe terhadap `external_key` lama. **Belum diuji dengan file asli** — hanya data sintetis; jalankan `npm run stmt:dryrun` pada file nyata dulu | **Fixed** (code); verifikasi file asli **Open** |

> **Dihapus (superseded Phase 1 reset):** FB-02 (year-close data), FB-03 (reclass pinjaman), FB-04 (plug BTN Feb), FB-05 (double Dr BTN), FB-07 (BIBIT→KAS), FB-08 (FA capitalize) — patch pada DB lama; buku saat ini dari re-import Excel CFO Jun 2026.

---

## Saran fitur (dari temuan audit)

Prioritas relatif terhadap pencegahan masalah yang sudah terjadi.

### P0 — cegah berulang

| ID | Saran | Pemicu (FB-…) | Relasi plan | Status |
|----|-------|---------------|-------------|--------|
| FS-2026-08-28-01 | **Bank vs book reconcile** — upload rekening koran, bandingkan saldo akhir vs buku per rekening | FB-06 | F16, U9 | **Partial** (2026-12-14: `balanceCheck` di `import_statement`, `get_summary` menampilkan selisih buku vs saldo statement per bank; UI upload belum) |
| FS-2026-08-28-02 | **Anti double-journal** — blok/warning jika Dr bank sama (date+amount+COA) dari `invoice_payment` + `bank_txn`/excel | FB-06 | — | **Done** (code 2026-12-14: `lib/journal-guards.ts`; hanya pasangan `invoice_payment` ↔ `bank_txn`, bukan excel/manual) |
| FS-2026-08-28-03 | **Year-close UI** — tutup P&L ke Laba Ditahan (ganti script `--apply-close`; skip untuk buku Excel) | FB-16 | — | **Backlog** |
| FS-2026-08-28-04 | **Toast/error surface** saat auto-journal gagal (payment, bank categorize, invoice issue) | — | F3, U4 | **Done** (code 2026-12-14: categorize atomik dalam 1 transaksi, error jurnal dilempar ke caller; invoice issue & payment sudah throw; jurnal manual kini balikin `ActionResult`) |
| FS-2026-09-08-01 | **Bank match + PPh** — field `taxWithheld` (atau auto 2%) saat categorize `invoice_payment` | FB-2026-09-08-01 | — | **Done** (code 2026-12-14) |
| FS-2026-09-08-02 | **Piutang non-staff / loan register** — COA + kategori terpisah dari Piutang Karyawan | FB-2026-09-08-03 | — | **Closed (lunas, by design 2026-12-14): pinjaman Vijay diakui sebagai piutang ke Herlangga (Herlangga pinjam dari Xerv, pinjamkan ke Vijay secara pribadi); tiap pembayaran Vijay = Herlangga bayar Piutang Karyawan. Lunas, saldo 0, tidak ada transaksi lagi.** |
| FS-2026-09-08-03 | **Bank category payroll** → Upah Harian (+ opsi potong piutang tanpa mutasi kas) | FB-2026-09-08-04 | — | **Done** (code 2026-12-14, sisi DB saja; migration enum belum diterapkan; opsi potong piutang belum) |
| FS-2026-12-13-01 | **Jurnal kategori yang hilang** — kalau mutasi sudah berkategori tapi jurnal `bank_txn`-nya tidak ada, simpan ulang harus mem-posting, bukan no-op | FB-2026-12-13-01 | — | **Done** (code 2026-12-14: `findCategorizedWithoutJournal()` di `lib/services/bank.ts`; flag `missing journals` kini di MCP `get_summary`; UI belum) |
| FS-2026-12-14-01 | **Bank rules (C1)** — rule description/amount/side → usulan kategori saat import; `auto_post` setelah ≥3 approval | FB-2026-12-14-07 | C1 (TODO-security) | **Done** (code 2026-12-14; migration + seed belum dijalankan) |
| FS-2026-12-14-02 | **Review queue (C2)** — satu halaman approve/edit/reject untuk kategori bank, jurnal, rule; alasan reject tersimpan | FB-2026-12-14-10 | C2 (TODO-security) | **Done** (code 2026-12-14; **butuh** `2026-12-14-review-proposals.sql`) |
| FS-2026-12-14-03 | **MCP v2 read + propose (C3)** — agent tanpa hak posting; `import_statement`, `propose_*`, `list_proposals` | FB-2026-12-14-09, FB-2026-12-14-11 | C3 (TODO-security) | **Done** (code 2026-12-14) |

### P1 — ops lebih rapi

| ID | Saran | Pemicu (FB-…) | Relasi plan | Status |
|----|-------|---------------|-------------|--------|
| FS-2026-08-28-05 | **Opening balance wizard** — plug hanya setelah match statement | FB-06 | — | **Backlog** |
| FS-2026-08-28-06 | **FA register** — cost, tarif/bulan, useful life, auto-stop dep | FB-09 | — | **Backlog** |
| FS-2026-08-28-07 | **Period soft-lock** — bulan sudah direconcile tidak bisa edit sembarangan | — | F20 | **Done** (code 2026-12-14: `app_settings.locked_through`, field di Settings; **butuh** `db/migrations/2026-12-14-period-lock.sql`; nilai kunci belum diisi) |
| FS-2026-08-28-08 | **Upload rekening koran** di UI Bank (selain paste CSV) | FB-06 | F16 | **Partial** (2026-12-14: `import_statement` MCP + `lib/statements`; tombol upload di UI Bank belum) |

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
| `scripts/post-bca-aug-2026.ts --apply` | BCA Aug 2026 (48 mutasi) + BTN sepatu→staff_loan + potong piutang fee MR + UPAH Agus/Mirza |
| `scripts/post-herlangga-salary-potong.ts --apply` | Gaji Herlangga 1jt/bln potong piutang (Aug–Des 2026; Jul sudah ada) |
| `scripts/post-bca-sep-2026.ts --apply` | BCA Sep 2026 (65 mutasi) + Mirza fee return 225k |
| `scripts/post-bca-oct-2026.ts --apply` | BCA Okt 2026 (39 mutasi) + UPAH Agus/Mirza gaji Sep cair 1 Okt |
| `scripts/post-bca-nov-2026.ts --apply` | BCA Nov 2026 (35 mutasi) + UPAH + bagi hasil → Laba Ditahan |
| `scripts/seed-bank-rules.ts [--apply]` | Seed `bank_rules` (turunan dari mutasi berkategori + mapping tetap). Default dry-run (SELECT saja); `--apply` insert. Butuh migration `2026-12-14-bank-rules.sql` untuk `--apply` |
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
| 2026-12-13 | BTN 31 Jul: pajak bunga Rp 904 ada di mutasi bank, jurnal belum terbit; selisih buku vs koran Rp 903,82 |
| 2026-12-13 | `INV/07102026/XRV`: nominal buku Rp 17.430.000 sesuai mutasi 3 Nov, bukan PDF Rp 17.850.000 |
| 2026-12-13 | Posted BTN Aug–Nov 2026 (`scripts/post-btn-aug-nov-2026.ts`): 82 mutasi, 11 invoice, Jul tax fixed |
| 2026-12-14 | Posted BTN Dec 1–10 (`scripts/post-btn-dec-2026.ts`): 10 mutasi, INV/20112026+05122026 L |
| 2026-12-14 | Posted BCA Aug (`scripts/post-bca-aug-2026.ts`): 48 mutasi; sepatu BTN→staff_loan; potong piutang Herlangga 2.356.000; UPAH Agus/Mirza |
| 2026-12-14 | Kebijakan gaji Herlangga 1jt/bln potong piutang; backfill Aug–Des (`scripts/post-herlangga-salary-potong.ts`) |
| 2026-12-14 | Posted BCA Sep (`scripts/post-bca-sep-2026.ts`): 65 mutasi; rule IDCloud/Upwork/Vijay; Mirza fee return 225k |
| 2026-12-14 | Panduan: catat gaji Herlangga 1jt/bln potong Piutang Karyawan (tidak cair) di section Jurnal |
| 2026-12-14 | Posted BCA Okt (`scripts/post-bca-oct-2026.ts`): 39 mutasi; UPAH Agus/Mirza 1 Okt |
| 2026-12-14 | Posted BCA Nov (`scripts/post-bca-nov-2026.ts`): 35 mutasi; bagi hasil → Laba Ditahan Rp 3,5jt |
| 2026-12-14 | C0 (kode): PPh di bank categorize, repost jurnal hilang, kategori `payroll`, guard double-journal, error auto-journal ke caller, period lock. Migration belum diterapkan: `2026-12-14-bank-category-payroll.sql`, `2026-12-14-period-lock.sql` |
| 2026-12-14 | C1 (kode): `bank_rules` + kolom `proposed_*` di `bank_transactions`, `applyBankRules` setelah import, `/dashboard/bank/rules`, `scripts/seed-bank-rules.ts` (dry-run default). Migration belum diterapkan: `2026-12-14-bank-rules.sql`. Catatan: BCA CR leg interbank = `transfer`, bukan `interbank` (FB-2026-12-14-08) |
| 2026-12-14 | C2 (kode): `/dashboard/review` + `journal_proposals` + `bank_rules.status`, nav badge, Panduan section 5. C3 (kode): MCP `xerv-finance` v2 (read + propose saja, tanpa tool tulis lama), `lib/statements/` (BCA CSV, BTN XLSX), `app/api/agent/*` dihapus, `scripts/parse-statement-dryrun.ts`. Migration belum diterapkan: `2026-12-14-review-proposals.sql` |
