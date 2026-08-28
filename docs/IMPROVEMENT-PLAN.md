# XERV Finance — Improvement List & Action Plan

Dokumen ini merangkum **improvement fitur & UI** berdasarkan kondisi existing app, plus **action plan** bertahap supaya bisa dieksekusi tanpa over-scope.

**Temuan masalah & saran fitur dari audit/data:** lihat [`feedback.md`](./feedback.md) (log insiden, kebijakan ops, backlog P0–P2 dari buku nyata).

**Konteks singkat:** App sudah solid di AR (invoice + payment), bank mutasi match, double-entry journals, TB/P&L, export CSV, dan Hermes MCP. Yang paling polished: **Journals**. Yang paling tipikal kurang: master data UI, lifecycle invoice setelah create, balance sheet sungguhan, feedback error, dan konsistensi UI antar halaman.

---

## 1. Improvement List

### 1.1 Fitur — Prioritas Tinggi (koreksi / completeness)

| # | Improvement | Kenapa penting | Status sekarang |
|---|-------------|----------------|-----------------|
| F1 | **Void invoice → reverse journals + AR** | Void tanpa reverse bikin ledger & outstanding tidak akurat | Void soft-flag saja; journal issue tetap ada |
| F2 | **Edit invoice (sebelum ada payment / dengan guard)** | Ops sering typo amount, customer, period, project | Create-only |
| F3 | **Surfacing error auto-journal** | Silent fail = buku tidak balance tanpa user tahu | `console.error` lalu lanjut di issue/payment/bank fee |
| F4 | **Balance sheet yang benar** | Report "BS" sekarang potongan TB, bukan A = L + E | Truncated non-zero BS lines |
| F5 | **Filter & search invoice list** | List 200 tanpa search susah dipakai harian | Journals sudah punya filter; invoices belum |
| F6 | **Hapus / refund payment + reverse journal** | Salah match / double payment sering terjadi | Record payment only |
| F7 | **COA admin UI (CRUD chart of accounts)** | Tanpa UI, COA hanya seed/import — susah maintain | Dropdown di journal saja |
| F8 | **Bank account CRUD UI** | Kas/BCA/BTN hardcoded dari seed | Tidak ada halaman manage |

### 1.2 Fitur — Prioritas Sedang (ops harian)

| # | Improvement | Kenapa penting | Status sekarang |
|---|-------------|----------------|-----------------|
| F9 | **AR aging (0–30 / 31–60 / 61–90 / 90+)** | Dashboard outstanding tanpa aging kurang actionable | Total outstanding saja |
| F10 | **Dashboard drill-down** | Klik Outstanding → list invoice unpaid; Unreconciled → bank | Stats card static |
| F11 | **Edit journal (manual/excel) + reverse entry** | Koreksi voucher tanpa delete-recreate | Delete saja (manual/excel) |
| F12 | **Filter bulan di Reports** | Service TB sudah support month; UI year-only | Year filter only |
| F13 | **Export journals / TB / P&L / bank CSV** | Audit & Excel workflow | Invoices CSV only |
| F14 | **Customer delete (soft) + validation** | Data kotor / duplikat | Create/update only |
| F15 | **Projects page** | Project muncul dari invoice code; tidak ada master | Auto-create only |
| F16 | **Bank: file upload + dedup feedback** | Paste-only & duplicate di-skip diam-diam | Paste CSV/TSV |
| F17 | **Post PPh Final sebagai journal (opsional)** | PPh hanya dihitung di report, belum di buku | Computed on P&L only |
| F18 | **Invoice PDF / print** | Kirim ke customer / arsip | Tidak ada |

### 1.3 Fitur — Prioritas Rendah / Phase berikutnya

| # | Improvement | Catatan |
|---|-------------|---------|
| F19 | Credit note / invoice adjustment | Lebih bersih daripada edit amount setelah terbit |
| F20 | Period lock / soft close bulan | Cegah edit journal bulan yang sudah closed |
| F21 | Cash flow statement | Setelah BS & bank categorization lebih matang |
| F22 | GL inquiry (buku besar per akun) | **Done** — `/dashboard/ledger`, drill dari TB & Accounts, export CSV |
| F23 | Comparative reports (YoY / MoM) | Nice-to-have setelah filter period solid |
| F24 | Attachments (bukti transfer, invoice scan) | Storage Supabase |
| F25 | Roles / multi-user (viewer vs ops) | Sekarang login saja, tanpa RBAC |
| F26 | AP / bills / pembelian | Di luar scope AR-first sekarang |
| F27 | Auto-match bank rules | Setelah categorize workflow stabil |
| F28 | Audit log UI | Siapa void / edit / delete |

### 1.4 UI / UX — Prioritas Tinggi

| # | Improvement | Detail |
|---|-------------|--------|
| U1 | **Samakan pattern Journals ke halaman lain** | Dialog create, filter bar, pagination — jadikan template untuk Customers, Invoices, Bank |
| U2 | **Active nav highlight** | Nav di `dashboard/layout.tsx` belum menandai halaman aktif |
| U3 | **Shared table / empty / loading states** | Setiap page beda markup list; belum ada skeleton / empty yang konsisten |
| U4 | **Toast / inline error feedback** | Form submit gagal sering tidak jelas; especially auto-journal failures (F3) |
| U5 | **Ganti native `<select>` / raw button di Reports** | Pakai komponen UI yang sama (`Button`, Select Radix yang sudah ada di deps tapi unused) |
| U6 | **Confirm dialog untuk destructive actions** | Void, delete journal, delete payment — pattern Journals bisa digeneralisasi |

### 1.5 UI / UX — Prioritas Sedang

| # | Improvement | Detail |
|---|-------------|--------|
| U7 | **Dashboard lebih actionable** | Aging strip, quick links, top outstanding customers |
| U8 | **Invoice list: status chips + filters** | Status L/BL, unpaid, voided, search by number/customer |
| U9 | **Bank reconcile UX** | Split: unreconciled queue vs history; visual match confidence |
| U10 | **Reports: tabs / section nav** | P&L, TB, BS, Project P&L sekarang stacked — berat di satu page |
| U11 | **Mobile polish** | Nav sudah scroll; form multi-line journal & bank paste masih desktop-first |
| U12 | **Settings page** | Company name, tahun default, PPh rate, bank accounts, COA link |
| U13 | **Paket Radix unused** | `select`, `tabs`, `dropdown-menu`, `separator` sudah di `package.json` — pakai atau bersihkan |
| U14 | **Hapus dead code** | Mis. fetch `banks` lalu void di invoices page |

### 1.6 UI / UX — Polish

| # | Improvement | Detail |
|---|-------------|--------|
| U15 | Chart library ringan untuk monthly revenue | CSS bars OK; recharts/etc. kalau mau tooltip + multi-series |
| U16 | Sticky table header + denser number columns | IDR alignment (tabular-nums) di semua list |
| U17 | Keyboard shortcuts ops (j = new journal, / = search) | Ops power-user |
| U18 | Dark mode | **Tidak prioritas** — app internal stone/emerald sudah jelas |

### 1.7 Technical / reliability (dampak fitur & UI)

| # | Improvement | Detail |
|---|-------------|--------|
| T1 | Transaksi DB: invoice create + journal atomic | Jangan biarkan invoice tanpa journal |
| T2 | Idempotency bank import | Feedback "N skipped duplicates" ke UI |
| T3 | Rotasi / jangan commit sample `HERMES_API_KEY` di `.env.example` jika pernah real | Security hygiene |
| T4 | Health endpoint: jangan expose terlalu banyak diagnostic di production | Ops vs security tradeoff |
| T5 | Shared UI primitives: Select, Tabs, Table, Toast, ConfirmDialog | Unlock U1–U10 |

---

## 2. Action Plan

Prinsip: **fix correctness dulu → samakan UX Journals → enrich ops features → reports/master data → nice-to-have.**

Estimasi relatif: **S** ≤ 1 hari · **M** 2–4 hari · **L** ~1 minggu · **XL** > 1 minggu

---

### Phase 0 — Quick wins (1 minggu)

Tujuan: mengurangi bug silent & inkonsistensi kecil tanpa merombak domain.

| Step | Item | Size | Deliverable |
|------|------|------|-------------|
| 0.1 | U2 Active nav | S | Link aktif di layout |
| 0.2 | U14 Dead code cleanup | S | Invoices page bersih |
| 0.3 | U5 Reports pakai Button/Input shared | S | Filter year konsisten |
| 0.4 | F3 + T1 Error surface auto-journal | M | Toast/alert jika journal gagal; ideally transactional create |
| 0.5 | U6 Confirm void / delete | S | Dialog konfirmasi |
| 0.6 | F5 Invoice search + status filter (minimal) | M | Query params seperti journals |

**Definition of done Phase 0:** User selalu tahu kalau posting journal gagal; nav & reports terasa satu sistem; invoice list bisa dicari.

---

### Phase 1 — Accounting correctness (1–2 minggu)

Tujuan: buku tidak bohong saat void / salah bayar.

| Step | Item | Size | Deliverable |
|------|------|------|-------------|
| 1.1 | F1 Void → reverse journals | M | Reversal entry atau soft-reverse linked ke source |
| 1.2 | F6 Payment delete/refund + reverse | M | Outstanding AR & bank match konsisten |
| 1.3 | F2 Edit invoice dengan guard | M | Block edit jika paid / atau force reverse+repost |
| 1.4 | F11 Journal reverse (system-safe) | M | Reverse entry instead of destructive delete where possible |
| 1.5 | T2 Bank import feedback | S | "Imported X, skipped Y duplicates" |

**Definition of done Phase 1:** Void & koreksi payment tidak meninggalkan journal orphan; TB tetap balance setelah koreksi.

---

### Phase 2 — UI consistency pass (1–2 minggu)

Tujuan: semua modul terasa seperti Journals.

| Step | Item | Size | Deliverable |
|------|------|------|-------------|
| 2.1 | T5 Shared Table, Toast, Select, Tabs, Confirm | M | Komponen reusable |
| 2.2 | U1 Customers: dialog create/edit + filters | M | Pattern journals |
| 2.3 | U1/U8 Invoices: dialog create + filter bar + pagination | M | Tidak full-page form + list |
| 2.4 | U9 Bank: unreconciled queue UX | M | Fokus match dulu |
| 2.5 | U3 Empty & loading states | S | Skeleton / empty copy seragam |
| 2.6 | U4 Toast di semua mutations | S | Success/error feedback |

**Definition of done Phase 2:** Customers / Invoices / Bank / Journals share layout language; tidak ada form submit "diam".

---

### Phase 3 — Dashboard & Reports yang dipakai (1–2 minggu)

| Step | Item | Size | Deliverable |
|------|------|------|-------------|
| 3.1 | F9 AR aging di dashboard | M | Bucket + amounts |
| 3.2 | F10 Drill-down cards | S | Link ke filtered lists |
| 3.3 | F4 Real balance sheet | L | Assets, liabilities, equity; check A = L+E |
| 3.4 | F12 Month filter reports | S | Year + month |
| 3.5 | U10 Reports tabs | S | P&L / TB / BS / Project |
| 3.6 | F13 Export journals + TB + P&L | M | CSV endpoints + UI |

**Definition of done Phase 3:** Closing bulanan bisa dicek dari app (P&L + BS + aging) tanpa Excel manual.

---

### Phase 4 — Master data & settings (1 minggu)

| Step | Item | Size | Deliverable |
|------|------|------|-------------|
| 4.1 | F7 COA admin UI | M | List + create/edit/deactivate |
| 4.2 | F8 Bank accounts UI | S | CRUD Kas/BCA/BTN + baru |
| 4.3 | F15 Projects page | S | List + rename/archive |
| 4.4 | F14 Customer soft-delete | S | Guard jika masih punya invoice |
| 4.5 | U12 Settings page | M | Default year, PPh rate, company label |

**Definition of done Phase 4:** Tidak perlu seed/script untuk ubah COA / bank / project sehari-hari.

---

### Phase 5 — Ops extras (opsional, backlog)

| Step | Item | Size |
|------|------|------|
| 5.1 | F18 Invoice PDF | M |
| 5.2 | F17 Post PPh journal | M |
| 5.3 | F16 Bank file upload | S |
| 5.4 | F20 Period lock | L |
| 5.5 | F22 GL inquiry | M |
| 5.6 | F25 Roles | L |
| 5.7 | F19 Credit notes | L |
| 5.8 | Hermes: mirror tool baru (void reverse, aging, BS, export) | M |

---

## 3. Urutan eksekusi yang disarankan (ringkas)

```
Week 1     → Phase 0 (quick wins + error visibility)
Week 2–3   → Phase 1 (void/payment/journal correctness)
Week 4–5   → Phase 2 (UI consistency)
Week 6–7   → Phase 3 (dashboard aging + real BS + export)
Week 8     → Phase 4 (COA / bank / projects / settings)
Backlog    → Phase 5
```

Kalau resource sempit, **minimum path yang worth it:**

1. F3/T1 (jangan silent fail)  
2. F1 + F6 (void & payment reverse)  
3. F5 + U1 invoices (cari invoice)  
4. F9 aging  
5. F4 balance sheet  

---

## 4. Mapping ke area existing

| Area | Path utama | Fokus improvement |
|------|------------|-------------------|
| Dashboard | `app/dashboard/page.tsx` | F9, F10, U7 |
| Customers | `app/dashboard/customers/page.tsx` | U1, F14 |
| Invoices | `app/dashboard/invoices/*` | F1, F2, F5, F6, U8, F18 |
| Bank | `app/dashboard/bank/page.tsx` | F8, F16, U9, T2 |
| Journals | `app/dashboard/journals/*` | F11 (sudah paling maju — jadikan template) |
| Reports | `app/dashboard/reports/page.tsx` | F4, F12, F13, U5, U10 |
| Export | `app/dashboard/export/page.tsx` | F13 |
| Shell | `app/dashboard/layout.tsx` | U2, U12 |
| Posting | `lib/journals.ts` | F1, F3, T1, F17 |
| Agent | `app/api/mcp`, `hermes/` | Mirror fitur baru di Phase 5 |

---

## 5. Catatan scope

- App ini **AR-first** (sales, bank in, journals). Jangan geser ke AP/payroll/inventory sebelum Phase 1–3 selesai.
- Journals UX adalah **referensi desain** — jangan invent pattern baru per halaman.
- Setiap fitur mutasi uang harus: **UI + service + (jika relevan) MCP tool** supaya Hermes tetap sinkron.

---

*Generated from codebase review — XERV Finance (PT Elang Senang Sejahtera).*
`)