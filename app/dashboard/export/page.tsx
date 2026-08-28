import { getDefaultYear } from "@/lib/services/settings";
import { InfoTooltip } from "@/components/info-tooltip";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function ExportPage() {
  const year = await getDefaultYear();
  const yearQuery = `year=${year}`;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Export</h1>
        <p className="text-sm text-stone-500">
          CSV exports for accountant (default year {year})
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-1.5">
              <CardTitle>Invoices CSV</CardTitle>
              <InfoTooltip content="Semua invoice non-void: nomor, customer, periode, amount, paid, cost, status, notes." />
            </div>
            <CardDescription>
              Download all non-voided invoices as CSV
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <a href="/api/export/invoices">Download invoices.csv</a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-1.5">
              <CardTitle>Journals CSV</CardTitle>
              <InfoTooltip content="Baris jurnal flat untuk tahun terpilih: tanggal, ref, memo, project, akun, debit, credit. Berguna untuk audit di Excel." />
            </div>
            <CardDescription>
              Flat journal lines for {year} (date, account, debit, credit)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <a href={`/api/export/journals?${yearQuery}`}>
                Download journals.csv
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-1.5">
              <CardTitle>Trial balance CSV</CardTitle>
              <InfoTooltip content="Saldo per akun (COA) untuk tahun terpilih: debit, credit, dan balance. Sama dengan tab Trial balance di Reports." />
            </div>
            <CardDescription>Account balances for {year}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <a href={`/api/export/trial-balance?${yearQuery}`}>
                Download trial-balance.csv
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-1.5">
              <CardTitle>Profit & Loss CSV</CardTitle>
              <InfoTooltip content="Ringkasan P&L: revenue, COGS, gross profit, expenses, operating profit, PPh Final, earning after tax." />
            </div>
            <CardDescription>P&L summary lines for {year}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <a href={`/api/export/pnl?${yearQuery}`}>Download pnl.csv</a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-1.5">
              <CardTitle>Buku Besar CSV</CardTitle>
              <InfoTooltip content="Mutasi per akun COA: tanggal, ref, memo, debit, credit, saldo berjalan. Pilih akun di halaman Buku Besar lalu export, atau tambahkan ?account=KODE di URL." />
            </div>
            <CardDescription>
              General ledger per account — open{" "}
              <a href="/dashboard/ledger" className="underline underline-offset-2">
                Buku Besar
              </a>{" "}
              to pick COA and export
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <a href="/dashboard/ledger">Open Buku Besar</a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
