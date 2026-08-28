import Link from "next/link";
import { Suspense } from "react";
import { listAccounts } from "@/lib/services/accounts";
import { AccountsFilters } from "@/components/accounts-filters";
import { AddAccountDialog } from "@/components/add-account-dialog";
import { EditAccountDialog } from "@/components/edit-account-dialog";
import { ToggleAccountActiveButton } from "@/components/toggle-account-active-button";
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

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const q = firstParam(params.q)?.trim() || undefined;
  const typeParam = firstParam(params.type);
  const statementType =
    typeParam === "BS" || typeParam === "LR" ? typeParam : undefined;
  const includeInactive = firstParam(params.inactive) === "1";
  const page = parsePositiveInt(firstParam(params.page)) ?? 1;

  const result = await listAccounts({
    q,
    statementType,
    includeInactive,
    page,
    pageSize: 50,
  });
  const { items, total, pageSize } = result;
  const hasActiveFilters = Boolean(q || statementType || includeInactive);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Chart of accounts</h1>
          <p className="text-sm text-stone-500">
            Maintain COA for journals, bank, and reports
          </p>
        </div>
        <AddAccountDialog />
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <AccountsFilters />
      </Suspense>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>Accounts</CardTitle>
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
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Flags</TableHead>
                  <TableHead className="w-[200px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((account) => (
                  <TableRow key={account.id}>
                    <TableCell className="font-medium tabular-nums">
                      {account.code}
                    </TableCell>
                    <TableCell>{account.name}</TableCell>
                    <TableCell>{account.statementType}</TableCell>
                    <TableCell className="space-x-1">
                      {account.isHeader ? (
                        <Badge variant="muted">Header</Badge>
                      ) : null}
                      {account.isActive ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="warning">Inactive</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        {!account.isHeader ? (
                          <Button asChild variant="outline" size="sm">
                            <Link
                              href={`/dashboard/ledger?account=${encodeURIComponent(account.code)}`}
                            >
                              Buku besar
                            </Link>
                          </Button>
                        ) : null}
                        <EditAccountDialog account={account} />
                        <ToggleAccountActiveButton
                          accountId={account.id}
                          accountCode={account.code}
                          isActive={account.isActive}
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
                  ? "No accounts match these filters."
                  : "No accounts yet."
              }
              description={
                hasActiveFilters
                  ? "Try a different search or include inactive."
                  : "Add your first COA account, or run the seed script."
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
