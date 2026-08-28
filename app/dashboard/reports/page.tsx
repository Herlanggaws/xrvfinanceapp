import Link from "next/link";
import { Suspense } from "react";
import {
  getBalanceSheet,
  getProfitAndLoss,
  getProjectPnl,
  getTrialBalance,
} from "@/lib/actions/journals";
import { formatIdr } from "@/lib/money";
import { getDefaultYear } from "@/lib/services/settings";
import { InfoTooltip } from "@/components/info-tooltip";
import { ReportsFilters } from "@/components/reports-filters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSkeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function parseYear(value: string | undefined, fallback: number) {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n > 1900 ? Math.trunc(n) : fallback;
}

function parseMonth(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? Math.trunc(n) : undefined;
}

function periodLabel(year: number, month?: number) {
  if (month == null) return String(year);
  return `${year} YTD through ${String(month).padStart(2, "0")}`;
}

function balanceSheetPeriodLabel(year: number, month?: number) {
  if (month == null) return `cumulative through ${year}`;
  return `cumulative through ${year}-${String(month).padStart(2, "0")}`;
}

function exportHref(
  kind: "journals" | "trial-balance" | "pnl",
  year: number,
  month?: number,
) {
  const params = new URLSearchParams({ year: String(year) });
  if (month != null) params.set("month", String(month));
  return `/api/export/${kind}?${params.toString()}`;
}

function ledgerHref(accountCode: string, year: number, month?: number) {
  const params = new URLSearchParams({
    account: accountCode,
    year: String(year),
  });
  if (month != null) params.set("month", String(month));
  return `/dashboard/ledger?${params.toString()}`;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const defaultYear = await getDefaultYear();
  const year = parseYear(firstParam(params.year), defaultYear);
  const month = parseMonth(firstParam(params.month));
  const tabParam = firstParam(params.tab);
  const tab =
    tabParam === "bs" || tabParam === "tb" || tabParam === "project"
      ? tabParam
      : "pnl";

  const years = [defaultYear, defaultYear - 1, defaultYear - 2, defaultYear - 3];
  if (!years.includes(year)) years.unshift(year);

  const [tb, pnl, bs, projectPnl] = await Promise.all([
    getTrialBalance(year, month),
    getProfitAndLoss(year, month),
    getBalanceSheet(year, month),
    getProjectPnl(year, month),
  ]);

  const debitTotal = tb.reduce((s, r) => s + r.debit, 0);
  const creditTotal = tb.reduce((s, r) => s + r.credit, 0);
  const label = periodLabel(year, month);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="text-sm text-stone-500">
          P&L, balance sheet, trial balance, and project profitability
        </p>
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <ReportsFilters years={years} defaultYear={defaultYear} />
      </Suspense>

      {tab === "pnl" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <div className="flex items-center gap-1.5">
                <CardTitle>Profit & Loss — {label}</CardTitle>
                <InfoTooltip content="Laporan laba rugi dari jurnal: pendapatan (41/71), COGS (51), beban (61/72), lalu PPh Final 0.5% dari revenue. Filter bulan = akumulasi YTD sampai bulan tersebut." />
              </div>
              <CardDescription>Includes PPh Final 0.5%</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <a href={exportHref("pnl", year, month)}>Export CSV</a>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Revenue" value={formatIdr(pnl.revenue)} />
            <Row label="COGS" value={formatIdr(pnl.cogs)} />
            <Row label="Gross profit" value={formatIdr(pnl.grossProfit)} />
            <Row label="Expenses" value={formatIdr(pnl.expenses)} />
            <Row
              label="Operating profit"
              value={formatIdr(pnl.operatingProfit)}
            />
            <Row label="PPh Final 0.5%" value={formatIdr(pnl.pphFinal)} />
            <Row
              label="Earning after tax"
              value={formatIdr(pnl.earningAfterTax)}
              strong
            />
          </CardContent>
        </Card>
      ) : null}

      {tab === "bs" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <div className="flex items-center gap-1.5">
                <CardTitle>
                  Balance sheet — {balanceSheetPeriodLabel(year, month)}
                </CardTitle>
                <InfoTooltip content="Neraca kumulatif: saldo akun BS dari semua jurnal sampai akhir periode (termasuk tahun sebelumnya). Laba tahun berjalan dan PPh Final dihitung dari P&L tahun filter. Laba tahun lalu yang belum di-close ke Laba Ditahan di-plug otomatis." />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-stone-500">
                <span>Assets = Liabilities + Equity</span>
                {bs.balanced ? (
                  <Badge variant="success">Balanced</Badge>
                ) : (
                  <Badge variant="warning">Out of balance</Badge>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-8">
            {bs.warnings.length > 0 ? (
              <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <p className="font-medium">Anomali data</p>
                <ul className="list-disc space-y-1 pl-5">
                  {bs.warnings.map((w) => (
                    <li key={w.code}>{w.message}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <BalanceSection
              title="Assets"
              tooltip="Akun aset (kode 1xxx): kas, bank, piutang, dll. Saldo kumulatif = debit − credit."
              lines={bs.assets}
              total={bs.totals.assets}
            />
            <BalanceSection
              title="Liabilities"
              tooltip="Akun liabilitas (kode 2xxx) plus PPh Final terutang yang dihitung dari P&L. Saldo = credit − debit."
              lines={bs.liabilities}
              total={bs.totals.liabilities}
            />
            <BalanceSection
              title="Equity"
              tooltip="Akun ekuitas (kode 3xxx) plus laba tahun berjalan dari P&L, dan laba tahun lalu belum ditutup bila ada. Akun Laba Berjalan di COA diganti plug computed agar tidak double-count."
              lines={bs.equity}
              total={bs.totals.equity}
            />
            <div className="space-y-2 border-t border-stone-200 pt-4 text-sm">
              <Row
                label="Total assets"
                value={formatIdr(bs.totals.assets)}
                strong
              />
              <Row
                label="Total liabilities + equity"
                value={formatIdr(bs.totals.liabilitiesPlusEquity)}
                strong
              />
              {!bs.balanced ? (
                <p className="text-xs text-amber-700">
                  Difference{" "}
                  {formatIdr(
                    Math.abs(
                      bs.totals.assets - bs.totals.liabilitiesPlusEquity,
                    ),
                  )}
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === "tb" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <div className="flex items-center gap-1.5">
                <CardTitle>Trial balance — {label}</CardTitle>
                <InfoTooltip content="Neraca saldo periode (tahun penuh atau YTD sampai bulan): total debit dan credit per akun dari jurnal di tahun filter saja — tidak termasuk saldo tahun sebelumnya. Balance = debit − credit. Dipakai sebagai dasar P&L. Balance sheet memakai saldo kumulatif terpisah." />
              </div>
              <CardDescription>
                Debit {formatIdr(debitTotal)} · Credit {formatIdr(creditTotal)}
                {" · "}
                <Link
                  href="/dashboard/ledger"
                  className="underline underline-offset-2"
                >
                  Buku Besar per akun
                </Link>
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <a href={exportHref("trial-balance", year, month)}>Export CSV</a>
            </Button>
          </CardHeader>
          <CardContent>
            {tb.length > 0 ? (
              <Table className="min-w-[700px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>COA</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Debit</TableHead>
                    <TableHead>Credit</TableHead>
                    <TableHead>Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tb.map((r) => (
                    <TableRow key={r.code}>
                      <TableCell>
                        <Link
                          href={ledgerHref(r.code, year, month)}
                          className="tabular-nums underline-offset-2 hover:underline"
                        >
                          {r.code}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={ledgerHref(r.code, year, month)}
                          className="underline-offset-2 hover:underline"
                        >
                          {r.name}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {r.debit ? formatIdr(r.debit) : ""}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {r.credit ? formatIdr(r.credit) : ""}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatIdr(r.balance)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState title="No trial balance rows for this period." />
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "project" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <div className="flex items-center gap-1.5">
                <CardTitle>P&L by project — {label}</CardTitle>
                <InfoTooltip content="Profitabilitas per label project di jurnal: revenue (akun 41) dikurangi cost (akun 51/61). Baris Unassigned untuk jurnal tanpa project." />
              </div>
            </div>
            <Button asChild variant="outline" size="sm">
              <a href={exportHref("journals", year, month)}>
                Export journals CSV
              </a>
            </Button>
          </CardHeader>
          <CardContent>
            {projectPnl.length > 0 ? (
              <Table className="min-w-[600px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Project</TableHead>
                    <TableHead>Revenue</TableHead>
                    <TableHead>Cost</TableHead>
                    <TableHead>Profit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projectPnl.map((p) => (
                    <TableRow key={p.project}>
                      <TableCell>{p.project}</TableCell>
                      <TableCell className="tabular-nums">
                        {formatIdr(p.revenue)}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatIdr(p.cost)}
                      </TableCell>
                      <TableCell className="font-medium tabular-nums">
                        {formatIdr(p.profit)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState title="No project activity yet." />
            )}
          </CardContent>
        </Card>
      ) : null}

      <p className="text-xs text-stone-500">
        Need all exports?{" "}
        <Link href="/dashboard/export" className="underline underline-offset-2">
          Open export page
        </Link>
      </p>
    </div>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-stone-600">{label}</span>
      <span className={`tabular-nums ${strong ? "font-semibold" : ""}`}>
        {value}
      </span>
    </div>
  );
}

function BalanceSection({
  title,
  tooltip,
  lines,
  total,
}: {
  title: string;
  tooltip: string;
  lines: Array<{
    code: string;
    name: string;
    amount: number;
    isComputed?: boolean;
  }>;
  total: number;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold text-stone-800">{title}</h3>
        <InfoTooltip content={tooltip} label={`About ${title}`} />
      </div>
      {lines.length > 0 ? (
        <div className="space-y-2 text-sm">
          {lines.map((line) => (
            <div key={line.code} className="flex justify-between gap-4">
              <span className="text-stone-600">
                {line.isComputed ? line.name : `${line.code} ${line.name}`}
              </span>
              <span className="tabular-nums">{formatIdr(line.amount)}</span>
            </div>
          ))}
          <Row
            label={`Total ${title.toLowerCase()}`}
            value={formatIdr(total)}
            strong
          />
        </div>
      ) : (
        <p className="text-sm text-stone-500">
          No {title.toLowerCase()} balances.
        </p>
      )}
    </div>
  );
}
