import { Suspense } from "react";
import { listCustomers } from "@/lib/services/customers";
import { AddCustomerDialog } from "@/components/add-customer-dialog";
import { CustomersFilters } from "@/components/customers-filters";
import { DeleteCustomerButton } from "@/components/delete-customer-button";
import { EditCustomerDialog } from "@/components/edit-customer-dialog";
import { ListPagination } from "@/components/list-pagination";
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

function formatDate(value: Date | null) {
  if (!value) return "—";
  return value.toISOString().slice(0, 10);
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const q = firstParam(params.q)?.trim() || undefined;
  const page = parsePositiveInt(firstParam(params.page)) ?? 1;

  const result = await listCustomers({ q, page, pageSize: 25 });
  const { items, total, pageSize } = result;
  const hasActiveFilters = Boolean(q);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Customers</h1>
          <p className="text-sm text-stone-500">Customer master for invoices</p>
        </div>
        <AddCustomerDialog />
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <CustomersFilters />
      </Suspense>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>All customers</CardTitle>
          {total > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {total} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {items.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="w-[180px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-stone-600">
                      {c.notes || "—"}
                    </TableCell>
                    <TableCell className="text-stone-500">
                      {formatDate(c.updatedAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <EditCustomerDialog customer={c} />
                        <DeleteCustomerButton
                          customerId={c.id}
                          customerName={c.name}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              title={
                hasActiveFilters
                  ? "No customers match these filters."
                  : "No customers yet."
              }
              description={
                hasActiveFilters
                  ? "Try a different search term."
                  : "Add your first customer to start invoicing."
              }
            />
          )}
          <Suspense fallback={null}>
            <ListPagination page={result.page} pageSize={pageSize} total={total} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
