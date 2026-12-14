import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const sections = [
  { id: "setup", label: "1. Setup awal" },
  { id: "invoice", label: "2. Buat invoice" },
  { id: "payment", label: "3. Terima pembayaran" },
  { id: "bank", label: "4. Bank reconcile" },
  { id: "review", label: "5. Review usulan" },
  { id: "journals", label: "6. Jurnal" },
  { id: "reports", label: "7. Laporan & export" },
] as const;

export default function HelpPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Panduan pemakaian</h1>
        <p className="text-sm text-stone-500">
          Alur input harian supaya data AR, bank, dan jurnal tetap sinkron
        </p>
      </div>

      <nav aria-label="Daftar isi panduan">
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="text-stone-600 underline-offset-4 hover:text-stone-900 hover:underline"
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <GuideSection
        id="setup"
        title="1. Setup awal"
        description="Lakukan sekali (atau saat ada perubahan master data) sebelum input transaksi."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>
            Buka{" "}
            <GuideLink href="/dashboard/settings">Settings</GuideLink> — isi
            nama perusahaan, tahun default laporan, dan rate PPh Final.
          </li>
          <li>
            Setelah buku suatu bulan cocok dengan rekening koran, isi{" "}
            <strong className="font-medium text-stone-900">
              Period locked through
            </strong>{" "}
            di Settings. Jurnal, payment, dan kategori bank bertanggal
            sampai tanggal itu (termasuk reverse/hapus) ditolak dengan pesan
            error. Kosongkan untuk membuka semua periode.
          </li>
          <li>
            Kelola chart of accounts di{" "}
            <GuideLink href="/dashboard/accounts">Accounts</GuideLink> (dari
            Settings atau langsung). Nonaktifkan akun yang tidak dipakai.
          </li>
          <li>
            Daftarkan rekening kas/bank di{" "}
            <GuideLink href="/dashboard/bank/accounts">Bank accounts</GuideLink>{" "}
            dan hubungkan ke akun COA yang sesuai.
          </li>
          <li>
            Tambah pelanggan di{" "}
            <GuideLink href="/dashboard/customers">Customers</GuideLink>.
          </li>
          <li>
            (Opsional) Buat project di{" "}
            <GuideLink href="/dashboard/projects">Projects</GuideLink> agar
            invoice dan P&amp;L per project rapi.
          </li>
          <li>
            (Admin) Tambah akun login tim di{" "}
            <GuideLink href="/dashboard/settings/users">
              Settings → User management
            </GuideLink>{" "}
            — isi email dan password; user langsung bisa masuk.
          </li>
        </ol>
      </GuideSection>

      <GuideSection
        id="invoice"
        title="2. Buat invoice"
        description="Invoice menaikkan piutang (AR). Status awal biasanya BL (belum lunas)."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>Pastikan customer (dan project, jika dipakai) sudah ada.</li>
          <li>
            Buka{" "}
            <GuideLink href="/dashboard/invoices">Invoices</GuideLink> →{" "}
            <strong className="font-medium text-stone-900">Add invoice</strong>.
          </li>
          <li>
            Isi nomor, tanggal, customer, amount, periode, dan project
            (opsional). Field <strong className="font-medium text-stone-900">Cost</strong>{" "}
            = biaya pengerjaan invoice/project (HPP) untuk estimasi margin — tidak
            otomatis jadi jurnal COGS.
          </li>
          <li>
            Setelah tersimpan, status <BadgeInline>BL</BadgeInline>. Jurnal AR
            otomatis muncul di Journals.
          </li>
          <li>
            Edit invoice (amount, customer, periode, project) hanya jika belum
            ada pembayaran. Setelah ada payment, cost dan notes tetap bisa
            diubah. Void memakai tombol Void di detail invoice (membatalkan +
            reverse jurnal terkait).
          </li>
        </ol>
        <p className="mt-3 text-sm text-stone-500">
          Filter list: search, customer, status L/BL, aging, tahun, bulan,
          project, dan tampilkan voided.
        </p>
      </GuideSection>

      <GuideSection
        id="payment"
        title="3. Terima pembayaran"
        description="Catat uang masuk ke invoice supaya status beralih ke L saat lunas."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>
            Buka detail invoice dari daftar{" "}
            <GuideLink href="/dashboard/invoices">Invoices</GuideLink>.
          </li>
          <li>
            Di form pembayaran: isi tanggal,{" "}
            <strong className="font-medium text-stone-900">Bank amount</strong>{" "}
            (uang masuk rekening), bank tujuan, dan opsional{" "}
            <strong className="font-medium text-stone-900">PPh withheld</strong>{" "}
            jika customer memotong pajak (mis. PPh 23 2%).
          </li>
          <li>
            Settlement = bank + PPh. Submit — amount paid bertambah; jika lunas,
            status jadi <BadgeInline>L</BadgeInline>. Jurnal: debit bank (+
            debit PPh Dibayar di Muka bila ada potongan), kredit piutang.
          </li>
          <li>
            Contoh: invoice 21.500.000, transfer 21.070.000, PPh 430.000 → isi bank
            21.070.000 dan PPh withheld 430.000.
          </li>
          <li>
            Setelah ada payment, cost/notes masih bisa diedit di detail invoice.
            Salah input? Hapus payment (jurnal terkait ikut di-reverse).
          </li>
        </ol>
      </GuideSection>

      <GuideSection
        id="bank"
        title="4. Bank reconcile"
        description="Import mutasi lalu cocokkan ke invoice atau kategori lain supaya AR dan jurnal sinkron."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>
            Pastikan rekening ada di{" "}
            <GuideLink href="/dashboard/bank/accounts">Bank accounts</GuideLink>
            .
          </li>
          <li>
            Buka <GuideLink href="/dashboard/bank">Bank</GuideLink> →{" "}
            <strong className="font-medium text-stone-900">Import</strong>.
            Pilih rekening, lalu paste mutasi: CSV/TSV sederhana (tanggal,
            deskripsi, amount, CR/DB) atau export mutasi BCA / paste dari Excel.
            Header/footer BCA diabaikan; duplikat biasanya di-skip.
          </li>
          <li>
            Mutasi baru masuk tab{" "}
            <strong className="font-medium text-stone-900">To reconcile</strong>{" "}
            (Queue) dengan status <BadgeInline>uncategorized</BadgeInline>.
            Filter rekening lewat dropdown Bank account jika perlu.
          </li>
          <li>
            Setelah import, mutasi baru dicocokkan ke{" "}
            <GuideLink href="/dashboard/bank/rules">Bank rules</GuideLink>{" "}
            (tombol <strong className="font-medium text-stone-900">Bank rules</strong>{" "}
            di halaman Bank). Rule dengan priority tertinggi yang cocok hanya
            mengisi <em>usulan</em> kategori — mutasi tetap{" "}
            <BadgeInline>uncategorized</BadgeInline> sampai kamu Save. Di Queue,
            baris yang punya usulan menampilkan teks{" "}
            <strong className="font-medium text-stone-900">Proposed</strong>{" "}
            dan dropdown category sudah terisi usulannya — cek, ubah bila
            salah, lalu Save. Notifikasi import menyebut berapa baris yang
            cocok rule.
          </li>
          <li>
            Di Bank rules kamu bisa{" "}
            <strong className="font-medium text-stone-900">Edit</strong> (pola
            description tidak peka huruf besar/kecil, tipe{" "}
            <BadgeInline>contains</BadgeInline> /{" "}
            <BadgeInline>regex</BadgeInline>, rekening, side, rentang amount,
            kategori, priority) atau{" "}
            <strong className="font-medium text-stone-900">Deactivate</strong>{" "}
            rule yang salah. Halaman ini hanya menampilkan rule aktif; usulan
            rule baru (dari Claude) menunggu di{" "}
            <GuideLink href="/dashboard/review">Review</GuideLink>. Kolom Hits = berapa kali rule cocok. Rule dengan{" "}
            <strong className="font-medium text-stone-900">Auto post</strong>{" "}
            baru langsung memposting jurnal setelah disetujui minimal 3x (Save
            manual ke kategori yang sama dengan usulan dihitung 1 approval);
            mengubah pola/kategori rule mengulang hitungan dari 0. Rule awal
            dibuat lewat <code>scripts/seed-bank-rules.ts</code> (dry-run
            dulu).
          </li>
          <li>
            Baca kolom side: <BadgeInline>CR</BadgeInline> = uang masuk,{" "}
            <BadgeInline>DB</BadgeInline> = uang keluar.
          </li>
          <li>
            <strong className="font-medium text-stone-900">
              Pembayaran customer (CR):
            </strong>{" "}
            category → <BadgeInline>invoice_payment</BadgeInline>, pilih invoice
            outstanding (status <BadgeInline>BL</BadgeInline>) di dropdown Match
            invoice, lalu{" "}
            <strong className="font-medium text-stone-900">Save</strong>. Sistem
            otomatis mencatat payment di invoice itu (amount &amp; tanggal dari
            mutasi).
          </li>
          <li>
            Jika customer membayar net PPh, isi{" "}
            <strong className="font-medium text-stone-900">
              PPh withheld (Rp)
            </strong>{" "}
            yang muncul setelah invoice dipilih. Otomatis terisi 2% sisa
            piutang bila mutasi ≈ 98% sisa piutang (toleransi Rp 10); bank +
            PPh tidak boleh melebihi sisa piutang.
          </li>
          <li>
            <strong className="font-medium text-stone-900">
              Bukan pembayaran invoice:
            </strong>{" "}
            pilih category yang sesuai (
            <BadgeInline>fee</BadgeInline>, <BadgeInline>cogs</BadgeInline>,{" "}
            <BadgeInline>promo</BadgeInline>, <BadgeInline>meals</BadgeInline>,{" "}
            <BadgeInline>tools</BadgeInline>,{" "}
            <BadgeInline>payroll</BadgeInline>,{" "}
            <BadgeInline>staff_loan</BadgeInline>,{" "}
            <BadgeInline>external_loan</BadgeInline>,{" "}
            <BadgeInline>interbank</BadgeInline>,{" "}
            <BadgeInline>interest</BadgeInline>, <BadgeInline>tax</BadgeInline>,{" "}
            <BadgeInline>transfer</BadgeInline>,{" "}
            <BadgeInline>other</BadgeInline>), invoice boleh dikosongkan, lalu
            Save.
          </li>
          <li>
            Setelah Save (bukan uncategorized), baris pindah ke tab{" "}
            <strong className="font-medium text-stone-900">History</strong>.
            Dashboard menampilkan jumlah mutasi yang masih unreconciled.
          </li>
          <li>
            Salah kategori? Di{" "}
            <strong className="font-medium text-stone-900">History</strong>{" "}
            (atau Queue) ubah category lalu{" "}
            <strong className="font-medium text-stone-900">Save</strong> lagi.
            Untuk kategori yang auto-jurnal (
            <BadgeInline>fee</BadgeInline>, <BadgeInline>cogs</BadgeInline>,{" "}
            <BadgeInline>promo</BadgeInline>, <BadgeInline>meals</BadgeInline>,{" "}
            <BadgeInline>tools</BadgeInline>,{" "}
            <BadgeInline>payroll</BadgeInline>,{" "}
            <BadgeInline>staff_loan</BadgeInline>,{" "}
            <BadgeInline>external_loan</BadgeInline>,{" "}
            <BadgeInline>interbank</BadgeInline>,{" "}
            <BadgeInline>interest</BadgeInline>
            ), jurnal lama di-reverse otomatis dan jurnal baru dibuat sesuai
            kategori. Set ke <BadgeInline>uncategorized</BadgeInline> untuk
            mengembalikan ke Queue.
          </li>
          <li>
            Mutasi sudah berkategori tapi jurnalnya hilang? Save ulang baris
            itu — jurnal akan diposting. Jika jurnal gagal dibuat (COA
            kurang, periode terkunci, atau terdeteksi double journal dengan
            payment invoice di tanggal+jumlah+bank yang sama), Save ditolak
            dengan pesan error dan tidak ada yang tersimpan setengah jalan.
          </li>
        </ol>
        <p className="mt-3 text-sm text-stone-500">
          Tips: match invoice hanya untuk mutasi CR + category invoice_payment.
          Dropdown invoice hanya menampilkan yang masih BL. Import ulang file
          yang sama biasanya hanya menampilkan duplicates skipped. Mapping
          jurnal: <BadgeInline>fee</BadgeInline> → adm bank;{" "}
          <BadgeInline>cogs</BadgeInline> → beban pembelian / HPP;{" "}
          <BadgeInline>promo</BadgeInline> → iklan &amp; promosi (mis. RECLUB
          free trial); <BadgeInline>meals</BadgeInline> → meals &amp;
          entertainment; <BadgeInline>tools</BadgeInline> → perlengkapan alat
          kerja &amp; kantor (mis. Cursor, GSuite / SaaS);{" "}
          <BadgeInline>payroll</BadgeInline> (hanya DB) → Upah Harian
          5100-99-0115;{" "}
          <BadgeInline>staff_loan</BadgeInline> → piutang
          karyawan; <BadgeInline>external_loan</BadgeInline> → hutang pinjaman
          (CR = terima pinjaman, DB = bayar/cicil);{" "}
          <BadgeInline>interbank</BadgeInline> → pindah kas BCA↔BTN (atau
          Kas↔BCA); categorize di <em>satu</em> sisi mutasi saja supaya tidak
          dobel; <BadgeInline>interest</BadgeInline> (CR) → pendapatan bunga;{" "}
          <BadgeInline>tax</BadgeInline> (DB) → adm bank / PPh bunga.{" "}
          <BadgeInline>transfer</BadgeInline> / <BadgeInline>other</BadgeInline>{" "}
          belum auto-jurnal — pakai Journals manual bila perlu.
        </p>
      </GuideSection>

      <GuideSection
        id="review"
        title="5. Review usulan"
        description="Claude dan bank rules hanya mengusulkan. Tidak ada yang masuk buku sebelum kamu menyetujuinya di sini."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>
            Buka <GuideLink href="/dashboard/review">Review</GuideLink>. Badge
            angka di menu = jumlah usulan yang menunggu. Isinya tiga daftar:{" "}
            <strong className="font-medium text-stone-900">
              Bank categorizations
            </strong>{" "}
            (usulan kategori untuk mutasi uncategorized),{" "}
            <strong className="font-medium text-stone-900">Journals</strong>{" "}
            (usulan jurnal non-bank), dan{" "}
            <strong className="font-medium text-stone-900">Bank rules</strong>{" "}
            (usulan rule baru).
          </li>
          <li>
            <strong className="font-medium text-stone-900">Approve</strong> —
            kategorisasi diposting lewat jalur yang sama dengan Save di Bank
            (dicatat atas nama kamu, PPh withheld ikut), lalu hitungan approval
            rule yang cocok bertambah. Usulan jurnal diposting sebagai jurnal
            manual yang balance. Usulan rule menjadi aktif (tetap tanpa auto
            post sampai disetujui 3x lewat alur biasa).
          </li>
          <li>
            <strong className="font-medium text-stone-900">Edit</strong> — ubah
            kategori, invoice, PPh withheld (bank), baris jurnal, atau pola rule
            sebelum menyetujui. Usulan tetap berstatus menunggu setelah diedit.
          </li>
          <li>
            <strong className="font-medium text-stone-900">Reject</strong> —
            isi alasan; usulan dihapus dari antrean dan alasannya tersimpan agar
            tidak diusulkan ulang. Mutasi bank yang ditolak kembali ke Queue
            sebagai <BadgeInline>uncategorized</BadgeInline>.
          </li>
          <li>
            <strong className="font-medium text-stone-900">Approve all</strong>{" "}
            menyetujui semua usulan sekaligus (rule, jurnal, lalu bank). Item
            yang gagal (mis. periode terkunci, invoice belum dipilih) tetap
            menunggu dan alasannya ditampilkan.
          </li>
          <li>
            Usulan pada tanggal yang sudah masuk{" "}
            <em>Period locked through</em> ditolak sistem. Usulan{" "}
            <BadgeInline>invoice_payment</BadgeInline> perlu invoice dipilih
            lewat Edit bila belum terisi.
          </li>
          <li>
            Claude terhubung lewat MCP <code>/api/mcp</code> (Bearer{" "}
            <code>AGENT_API_KEY</code>): ia bisa membaca laporan, mengimpor
            mutasi (BCA CSV / BTN XLSX; duplikat di-skip, ada cek saldo awal +
            kredit − debit = saldo akhir), dan mengusulkan kategori, jurnal,
            atau rule. Ia tidak bisa menyetujui atau memposting jurnal.
          </li>
        </ol>
      </GuideSection>

      <GuideSection
        id="journals"
        title="6. Jurnal"
        description="Buku besar double-entry. Banyak jurnal dibuat otomatis; manual untuk koreksi."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>
            Invoice issue, payment, dan beberapa aksi bank membuat jurnal
            otomatis — cek di{" "}
            <GuideLink href="/dashboard/journals">Journals</GuideLink>.
          </li>
          <li>
            Koreksi manual:{" "}
            <strong className="font-medium text-stone-900">Add journal</strong> —
            isi tanggal, memo, project (opsional), dan baris debit/credit yang
            balance.
          </li>
          <li>
            Filter by tahun, bulan, rentang tanggal (dari–sampai), dan project.
            Hapus hanya untuk jurnal yang boleh dihapus (biasanya manual/excel).
          </li>
          <li>
            Reverse entry dipakai untuk membatalkan jurnal tanpa menghapus
            history.
          </li>
          <li>
            Gaji Herlangga:{" "}
            <strong className="font-medium text-stone-900">
              Rp 1.000.000/bulan
            </strong>
            , tidak cair — jurnal manual tiap akhir bulan Dr Upah Harian / Cr
            Piutang Karyawan (ref{" "}
            <BadgeInline>UPAH-YYYY-MM-HERLANGGA</BadgeInline>, memo wajib
            menyebut potong hutang/piutang). Bukan mutasi bank.
          </li>
          <li>
            Bagi hasil usaha (sharing profit): bukan{" "}
            <BadgeInline>cogs</BadgeInline>. Kategori bank{" "}
            <BadgeInline>other</BadgeInline> lalu jurnal manual Dr Laba Ditahan
            / Cr bank.
          </li>
        </ol>
      </GuideSection>

      <GuideSection
        id="reports"
        title="7. Laporan & export"
        description="Pakai setelah transaksi bulan/tahun sudah masuk."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>
            <GuideLink href="/dashboard/reports">Reports</GuideLink> — P&amp;L,
            Trial Balance, Balance Sheet, Project P&amp;L. Filter tahun dan
            bulan.
            <ul className="mt-2 list-disc space-y-1 pl-5 text-stone-600">
              <li>
                <span className="font-medium text-stone-800">P&amp;L / Trial
                Balance</span>{" "}
                = aktivitas di tahun (atau YTD) yang dipilih saja.
              </li>
              <li>
                <span className="font-medium text-stone-800">Balance Sheet</span>{" "}
                = saldo kumulatif sampai akhir periode (termasuk tahun
                sebelumnya). Laba tahun berjalan &amp; PPh Final di-plug dari
                P&amp;L; laba tahun lalu yang belum di-close ke Laba Ditahan
                juga di-plug. Peringatan muncul bila ada saldo anomali (bank
                negatif, akumulasi depresiasi tanpa aset kotor, aset fully
                depreciated, dll.).
              </li>
              <li>
                <span className="font-medium text-stone-800">Trial Balance</span>{" "}
                — klik baris COA untuk buka{" "}
                <GuideLink href="/dashboard/ledger">Buku Besar</GuideLink>{" "}
                (mutasi per akun dari jurnal).
              </li>
              <li>
                <span className="font-medium text-stone-800">Depresiasi aset</span>{" "}
                — posting manual bulanan (Dr beban dep / Cr akumulasi dep). Bila
                net book aset sudah Rp&nbsp;0, hentikan depresiasi; tambah cost
                dulu jika ada asset baru.
              </li>
            </ul>
          </li>
          <li>
            <GuideLink href="/dashboard/ledger">Ledger</GuideLink> (Buku Besar)
            — mutasi per akun COA dari menu atas atau drill-down Trial Balance.
            Pilih akun, tahun, dan bulan; toggle{" "}
            <strong className="font-medium text-stone-900">Kumulatif</strong>{" "}
            (saldo awal termasuk tahun sebelumnya, seperti Balance Sheet) atau{" "}
            <strong className="font-medium text-stone-900">Periode saja</strong>{" "}
            (hanya mutasi tahun/bulan filter, seperti Trial Balance). Klik ref/memo
            untuk cari jurnal sumber. Export CSV dari halaman yang sama.
          </li>
          <li>
            <GuideLink href="/dashboard/export">Export</GuideLink> — unduh CSV
            invoices, journals, trial balance, P&amp;L, atau buku besar per akun
            (tahun default dari Settings).
          </li>
          <li>
            <GuideLink href="/dashboard">Dashboard</GuideLink> — ringkasan
            invoiced / paid / outstanding AR / unreconciled bank, plus aging.
            Klik kartu untuk drill-down ke list terkait.
          </li>
        </ol>
      </GuideSection>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Istilah singkat</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-medium text-stone-900">BL</dt>
              <dd className="text-stone-600">Belum lunas (ada sisa piutang)</dd>
            </div>
            <div>
              <dt className="font-medium text-stone-900">L</dt>
              <dd className="text-stone-600">Lunas</dd>
            </div>
            <div>
              <dt className="font-medium text-stone-900">AR</dt>
              <dd className="text-stone-600">
                Accounts receivable — piutang customer
              </dd>
            </div>
            <div>
              <dt className="font-medium text-stone-900">COA</dt>
              <dd className="text-stone-600">
                Chart of accounts — daftar akun jurnal
              </dd>
            </div>
            <div>
              <dt className="font-medium text-stone-900">CR</dt>
              <dd className="text-stone-600">
                Credit — uang masuk di mutasi bank
              </dd>
            </div>
            <div>
              <dt className="font-medium text-stone-900">DB</dt>
              <dd className="text-stone-600">
                Debit — uang keluar di mutasi bank
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function GuideSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-6">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function GuideLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="font-medium text-stone-900 underline-offset-4 hover:underline"
    >
      {children}
    </Link>
  );
}

function BadgeInline({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded bg-stone-100 px-1.5 py-0.5 font-medium text-stone-800">
      {children}
    </span>
  );
}
