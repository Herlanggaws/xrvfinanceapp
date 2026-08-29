import Link from "next/link";
import { Suspense } from "react";
import { asc, isNull } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import {
  listInvoiceProjectCodes,
  listInvoiceYears,
  listInvoices,
  parseArAgingBucket,
  parseInvoiceListSort,
  parseSortDir,
} from "@/lib/services/invoices";
import { getDefaultYear } from "@/lib/services/settings";
import { formatIdr } from "@/lib/money";
import { AddInvoiceDialog } from "@/components/add-invoice-dialog";
import { InvoiceColumnSort } from "@/components/invoice-column-sort";
import { InvoicesFilters } from "@/components/invoices-filters";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function parseMonth(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? Math.trunc(n) : undefined;
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    year?: string;
    month?: string;
    customer?: string;
    project?: string;
    voided?: string;
    aging?: string;
    sort?: string;
    dir?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const defaultYear = await getDefaultYear();

  const q = params.q?.trim() || undefined;
  const status =
    params.status === "L" || params.status === "BL" ? params.status : undefined;
  const yearParam = params.year;
  const year =
    yearParam === "all"
      ? undefined
      : yearParam
        ? Number(yearParam)
        : defaultYear;
  const month = parseMonth(params.month);
  const customerId = params.customer?.trim() || undefined;
  const projectCode = params.project?.trim() || undefined;
  const includeVoided = params.voided === "include";
  const aging = parseArAgingBucket(params.aging);
  const sort = parseInvoiceListSort(params.sort);
  const dir = parseSortDir(params.dir);
  const page = Math.max(1, Number(params.page ?? "1") || 1);

  const [customerRows, yearRows, projectCodes, listed] = await Promise.all([
    db
      .select({ id: customers.id, name: customers.name })
      .from(customers)
      .where(isNull(customers.deletedAt))
      .orderBy(asc(customers.name)),
    listInvoiceYears(),
    listInvoiceProjectCodes(),
    listInvoices({
      q,
      paymentStatus: status,
      year: year != null && Number.isFinite(year) ? year : undefined,
      month,
      customerId,
      projectCode,
      includeVoided,
      aging,
      sort,
      dir,
      page,
      pageSize: 25,
    }),
  ]);

  const years =
    yearRows.length > 0
      ? yearRows
      : [defaultYear, defaultYear - 1, defaultYear - 2];

  const { items: invoiceRows, total, pageSize } = listed;
  const hasActiveFilters = Boolean(
    q ||
      status ||
      aging ||
      month ||
      customerId ||
      projectCode ||
      includeVoided ||
      yearParam === "all" ||
      (year != null && year !== defaultYear),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Invoices</h1>
          <p className="text-sm text-stone-500">Sales invoices and AR status</p>
        </div>
        <AddInvoiceDialog customers={customerRows} />
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <InvoicesFilters
          years={years}
          defaultYear={defaultYear}
          customers={customerRows}
          projects={projectCodes}
        />
      </Suspense>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>Invoice list</CardTitle>
          {total > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {total} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {invoiceRows.length > 0 ? (
            <Table className="min-w-[800px]">
              <TableHeader>
                <TableRow>
                  <Suspense
                    fallback={
                      <>
                        <TableHead>Invoice</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Period</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Paid</TableHead>
                        <TableHead>Status</TableHead>
                      </>
                    }
                  >
                    <TableHead>
                      <InvoiceColumnSort column="invoice" label="Invoice" />
                    </TableHead>
                    <TableHead>
                      <InvoiceColumnSort column="customer" label="Customer" />
                    </TableHead>
                    <TableHead>
                      <InvoiceColumnSort column="period" label="Period" />
                    </TableHead>
                    <TableHead>
                      <InvoiceColumnSort column="amount" label="Amount" />
                    </TableHead>
                    <TableHead>
                      <InvoiceColumnSort column="paid" label="Paid" />
                    </TableHead>
                    <TableHead>
                      <InvoiceColumnSort column="status" label="Status" />
                    </TableHead>
                  </Suspense>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoiceRows.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell>
                      <div className="font-medium">{inv.invoiceNumber}</div>
                      {inv.isVoided ? (
                        <Badge variant="warning">Voided</Badge>
                      ) : null}
                    </TableCell>
                    <TableCell>{inv.customer?.name}</TableCell>
                    <TableCell>
                      {inv.year}-{String(inv.month).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatIdr(inv.amount)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatIdr(inv.amountPaid)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          inv.paymentStatus === "L" ? "success" : "warning"
                        }
                      >
                        {inv.paymentStatus}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/dashboard/invoices/${inv.id}`}>Open</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              title={
                hasActiveFilters
                  ? "No invoices match these filters."
                  : "No invoices yet."
              }
              description={
                hasActiveFilters
                  ? "Try adjusting search or filters."
                  : "Create your first invoice to start tracking AR."
              }
            />
          )}
          <Suspense fallback={null}>
            <ListPagination page={page} pageSize={pageSize} total={total} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
