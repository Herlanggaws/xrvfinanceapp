import { Suspense } from "react";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { getUnreconciledCount } from "@/lib/actions/bank";
import {
  listBankAccounts,
  listBankTransactionsFiltered,
} from "@/lib/services/bank";
import { BankFilters } from "@/components/bank-filters";
import { BankTxnRow } from "@/components/bank-txn-row";
import { ImportBankDialog } from "@/components/import-bank-dialog";
import { ListPagination } from "@/components/list-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSkeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function parsePositiveInt(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined;
}

export default async function BankPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const tab = firstParam(params.tab) === "history" ? "history" : "queue";
  const bankAccountId = firstParam(params.account) || undefined;
  const page = parsePositiveInt(firstParam(params.page)) ?? 1;

  const status = tab === "history" ? "reconciled" : "unreconciled";
  const pageSize = tab === "history" ? 50 : 25;

  const [banks, listed, openInvoices, unreconciled] = await Promise.all([
    listBankAccounts(),
    listBankTransactionsFiltered({
      status,
      bankAccountId,
      page,
      pageSize,
    }),
    db.query.invoices.findMany({
      where: eq(invoices.paymentStatus, "BL"),
      with: { customer: true },
      limit: 200,
    }),
    getUnreconciledCount(),
  ]);

  const bankOptions = banks.map((b) => ({ id: b.id, name: b.name }));
  const invoiceOptions = openInvoices.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    customerName: inv.customer?.name,
    remaining: inv.amount - inv.amountPaid,
  }));

  const { items: txnRows, total, page: currentPage, pageSize: size } = listed;
  const isQueue = tab === "queue";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Bank</h1>
          <p className="text-sm text-stone-500">
            Import mutasi and match payments
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button asChild variant="outline">
            <Link href="/dashboard/bank/rules">Bank rules</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/bank/accounts">Manage accounts</Link>
          </Button>
          {unreconciled > 0 ? (
            <Badge variant="warning">{unreconciled} unreconciled</Badge>
          ) : (
            <Badge variant="success">All reconciled</Badge>
          )}
          <ImportBankDialog banks={bankOptions} />
        </div>
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <BankFilters banks={bankOptions} unreconciledCount={unreconciled} />
      </Suspense>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>{isQueue ? "To reconcile" : "History"}</CardTitle>
          {total > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {total} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {txnRows.length > 0 ? (
            txnRows.map((txn) => (
              <BankTxnRow
                key={txn.id}
                txn={txn}
                openInvoices={invoiceOptions}
              />
            ))
          ) : (
            <EmptyState
              title={
                isQueue
                  ? "All caught up — no unreconciled transactions."
                  : "No reconciled transactions yet."
              }
              description={
                isQueue
                  ? "Import new bank rows or check History for matched items."
                  : "Categorized transactions will appear here."
              }
            />
          )}
          <Suspense fallback={null}>
            <ListPagination
              page={currentPage}
              pageSize={size}
              total={total}
            />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
