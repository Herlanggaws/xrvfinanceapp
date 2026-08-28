import { Suspense } from "react";
import { asc, and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import {
  listJournalProjectLabels,
  listJournals,
} from "@/lib/actions/journals";
import {
  findReversalsForEntries,
  isJournalDeletable,
  isJournalReversible,
  parseIsoDate,
} from "@/lib/services/journals";
import { getDefaultYear } from "@/lib/services/settings";
import { AddJournalDialog } from "@/components/add-journal-dialog";
import { JournalEntryCard } from "@/components/journal-entry-card";
import {
  JournalsFilters,
} from "@/components/journals-filters";
import { ListPagination } from "@/components/list-pagination";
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

export default async function JournalsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const currentYear = await getDefaultYear();

  const q = firstParam(params.q)?.trim() || undefined;
  const yearParam = firstParam(params.year);
  const year =
    yearParam === "all"
      ? undefined
      : (parsePositiveInt(yearParam) ?? currentYear);
  const month = parsePositiveInt(firstParam(params.month));
  const dateFrom = parseIsoDate(firstParam(params.from));
  const dateTo = parseIsoDate(firstParam(params.to));
  const project = firstParam(params.project) || undefined;
  const page = parsePositiveInt(firstParam(params.page)) ?? 1;

  const [coa, projectLabels, result] = await Promise.all([
    db
      .select({ code: accounts.code, name: accounts.name })
      .from(accounts)
      .where(and(eq(accounts.isActive, true), eq(accounts.isHeader, false)))
      .orderBy(asc(accounts.code)),
    listJournalProjectLabels(),
    listJournals({ q, year, month, dateFrom, dateTo, project, page, pageSize: 20 }),
  ]);

  const leafAccounts = coa;
  const projects = projectLabels.filter((p): p is string => Boolean(p));
  const years = Array.from(
    new Set([
      currentYear,
      currentYear - 1,
      currentYear - 2,
      ...(typeof year === "number" ? [year] : []),
    ]),
  ).sort((a, b) => b - a);

  const hasActiveFilters = Boolean(
    q ||
      month ||
      dateFrom ||
      dateTo ||
      project ||
      yearParam === "all" ||
      (year != null && year !== currentYear),
  );
  const { items: journals, total, pageSize } = result;
  const reversalMap = await findReversalsForEntries(journals.map((j) => j.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Journals</h1>
          <p className="text-sm text-stone-500">Double-entry vouchers</p>
        </div>
        <AddJournalDialog accounts={leafAccounts} />
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <JournalsFilters
          years={years}
          projects={projects}
          defaultYear={currentYear}
        />
      </Suspense>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>Recent entries</CardTitle>
          {total > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {total} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {journals.map((j) => {
            const amount = j.lines.reduce((s, l) => s + l.debit, 0);
            const reversalId = reversalMap.get(j.id);
            const showReverse =
              !isJournalDeletable(j.sourceType) &&
              isJournalReversible(j) &&
              !reversalId;
            return (
              <JournalEntryCard
                key={j.id}
                entry={j}
                lines={j.lines}
                amount={amount}
                showReverse={showReverse}
                isReversed={Boolean(reversalId)}
              />
            );
          })}
          {journals.length === 0 ? (
            <EmptyState
              title={
                hasActiveFilters
                  ? "No journals match these filters."
                  : "No journals yet."
              }
              description={
                hasActiveFilters
                  ? "Try adjusting search or filters."
                  : "Post a manual journal or create an invoice to get started."
              }
            />
          ) : null}
          <Suspense fallback={null}>
            <ListPagination
              page={result.page}
              pageSize={pageSize}
              total={total}
            />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
