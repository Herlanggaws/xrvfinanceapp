import Link from "next/link";
import { Suspense } from "react";
import { getGeneralLedger } from "@/lib/actions/journals";
import { formatIdr } from "@/lib/money";
import { listLeafAccountsForPicker } from "@/lib/services/accounts";
import { getDefaultYear } from "@/lib/services/settings";
import { InfoTooltip } from "@/components/info-tooltip";
import { LedgerFilters } from "@/components/ledger-filters";
import { ListPagination } from "@/components/list-pagination";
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

const SOURCE_LABELS: Record<string, string> = {
  manual: "Manual",
  excel: "Excel",
  invoice_issue: "Invoice",
  invoice_payment: "Payment",
  invoice_void: "Void",
  payment_delete: "Payment delete",
  bank_txn: "Bank",
  reverse: "Reversal",
};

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

function parsePositiveInt(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined;
}

function periodLabel(year: number, month?: number) {
  if (month == null) return String(year);
  return `${year} YTD through ${String(month).padStart(2, "0")}`;
}

function formatEntryDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function sourceLabel(sourceType: string | null) {
  if (!sourceType) return null;
  return SOURCE_LABELS[sourceType] ?? sourceType;
}

function journalSearchHref(line: {
  entryDate: string;
  refNumber: string | null;
  memo: string | null;
}) {
  const q = line.refNumber?.trim() || line.memo?.trim();
  if (q) {
    return `/dashboard/journals?q=${encodeURIComponent(q)}`;
  }
  return `/dashboard/journals?from=${line.entryDate}&to=${line.entryDate}`;
}

function exportHref(
  accountCode: string,
  year: number,
  month: number | undefined,
  mode: "cumulative" | "period",
) {
  const params = new URLSearchParams({
    account: accountCode,
    year: String(year),
  });
  if (month != null) params.set("month", String(month));
  if (mode === "period") params.set("mode", "period");
  return `/api/export/general-ledger?${params.toString()}`;
}

export default async function LedgerPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const defaultYear = await getDefaultYear();
  const accountCode = firstParam(params.account)?.trim() || "";
  const year = parseYear(firstParam(params.year), defaultYear);
  const month = parseMonth(firstParam(params.month));
  const modeParam = firstParam(params.mode);
  const mode = modeParam === "period" ? "period" : "cumulative";
  const page = parsePositiveInt(firstParam(params.page)) ?? 1;

  const years = [defaultYear, defaultYear - 1, defaultYear - 2, defaultYear - 3];
  if (!years.includes(year)) years.unshift(year);

  const accountOptions = await listLeafAccountsForPicker();
  const accounts = accountOptions.map((a) => ({ code: a.code, name: a.name }));

  let ledger = null;
  let ledgerError: string | null = null;

  if (accountCode) {
    try {
      ledger = await getGeneralLedger({
        accountCode,
        year,
        month,
        mode,
        page,
        pageSize: 50,
      });
    } catch (err) {
      ledgerError = err instanceof Error ? err.message : "Failed to load ledger";
    }
  }

  const label = periodLabel(year, month);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Buku Besar</h1>
        <p className="text-sm text-stone-500">
          Mutasi per akun (COA) dari jurnal — saldo kumulatif atau periode saja
        </p>
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <LedgerFilters
          accounts={accounts}
          years={years}
          defaultYear={defaultYear}
        />
      </Suspense>

      {!accountCode ? (
        <EmptyState
          title="Pilih akun COA"
          description="Pilih akun di filter atas, atau buka dari Trial Balance / halaman Accounts."
        />
      ) : ledgerError ? (
        <EmptyState title="Tidak bisa memuat buku besar" description={ledgerError} />
      ) : ledger ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <div className="flex items-center gap-1.5">
                <CardTitle>
                  {ledger.account.code} — {ledger.account.name}
                </CardTitle>
                <InfoTooltip
                  content={
                    mode === "cumulative"
                      ? "Mode kumulatif: saldo awal = net semua jurnal sebelum periode filter; saldo akhir = saldo awal + mutasi periode. Konsisten dengan Balance Sheet."
                      : "Mode periode saja: saldo awal 0; saldo akhir = net mutasi di periode filter saja. Konsisten dengan Trial Balance."
                  }
                />
              </div>
              <CardDescription>
                {label} · {ledger.account.statementType} ·{" "}
                {mode === "cumulative" ? "Kumulatif" : "Periode saja"}
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <a href={exportHref(accountCode, year, month, mode)}>Export CSV</a>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <SummaryCell
                label="Saldo awal"
                value={
                  mode === "period" && ledger.openingBalance === 0
                    ? "—"
                    : formatIdr(ledger.openingBalance)
                }
              />
              <SummaryCell
                label="Total debit periode"
                value={formatIdr(ledger.periodDebit)}
              />
              <SummaryCell
                label="Total kredit periode"
                value={formatIdr(ledger.periodCredit)}
              />
              <SummaryCell
                label="Saldo akhir"
                value={formatIdr(ledger.closingBalance)}
                strong
              />
            </div>

            {ledger.lines.length > 0 ? (
              <>
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Ref / Memo</TableHead>
                      <TableHead>Project</TableHead>
                      <TableHead>Sumber</TableHead>
                      <TableHead>Debit</TableHead>
                      <TableHead>Kredit</TableHead>
                      <TableHead>Saldo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ledger.lines.map((line) => {
                      const source = sourceLabel(line.sourceType);
                      const title =
                        line.memo?.trim() || line.refNumber || "Journal entry";
                      return (
                        <TableRow key={line.lineId}>
                          <TableCell className="whitespace-nowrap">
                            {formatEntryDate(line.entryDate)}
                          </TableCell>
                          <TableCell>
                            <Link
                              href={journalSearchHref(line)}
                              className="text-stone-900 underline-offset-2 hover:underline"
                            >
                              {title}
                            </Link>
                            {line.refNumber && line.memo ? (
                              <p className="text-xs text-stone-500">
                                {line.refNumber}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-stone-600">
                            {line.projectLabel ?? "—"}
                          </TableCell>
                          <TableCell>
                            {source ? (
                              <Badge variant="muted">{source}</Badge>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {line.debit ? formatIdr(line.debit) : ""}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {line.credit ? formatIdr(line.credit) : ""}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {formatIdr(line.runningBalance)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <Suspense fallback={null}>
                  <ListPagination
                    page={ledger.page}
                    pageSize={ledger.pageSize}
                    total={ledger.total}
                  />
                </Suspense>
              </>
            ) : (
              <EmptyState
                title="Tidak ada mutasi di periode ini"
                description={
                  mode === "cumulative" && ledger.openingBalance !== 0
                    ? `Saldo awal ${formatIdr(ledger.openingBalance)} — tidak ada baris jurnal baru di periode filter.`
                    : "Coba ubah tahun/bulan atau pilih akun lain."
                }
              />
            )}
          </CardContent>
        </Card>
      ) : null}

      <p className="text-xs text-stone-500">
        Drill-down dari{" "}
        <Link href="/dashboard/reports?tab=tb" className="underline underline-offset-2">
          Trial Balance
        </Link>{" "}
        atau{" "}
        <Link href="/dashboard/accounts" className="underline underline-offset-2">
          Chart of accounts
        </Link>
        .
      </p>
    </div>
  );
}

function SummaryCell({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="rounded-md border border-stone-200 px-3 py-2">
      <p className="text-xs text-stone-500">{label}</p>
      <p className={`tabular-nums ${strong ? "font-semibold" : ""}`}>{value}</p>
    </div>
  );
}
