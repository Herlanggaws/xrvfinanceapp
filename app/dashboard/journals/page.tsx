import { Suspense } from "react";
import { asc } from "drizzle-orm";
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
} from "@/lib/services/journals";
import { formatIdr } from "@/lib/money";
import { AddJournalDialog } from "@/components/add-journal-dialog";
import { DeleteJournalButton } from "@/components/delete-journal-button";
import { ReverseJournalButton } from "@/components/reverse-journal-button";
import {
  JournalsFilters,
  JournalsPagination,
} from "@/components/journals-filters";
import { Badge } from "@/components/ui/badge";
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
  const now = new Date();
  const currentYear = now.getFullYear();

  const q = firstParam(params.q)?.trim() || undefined;
  const yearParam = firstParam(params.year);
  const year =
    yearParam === "all"
      ? undefined
      : (parsePositiveInt(yearParam) ?? currentYear);
  const month = parsePositiveInt(firstParam(params.month));
  const project = firstParam(params.project) || undefined;
  const page = parsePositiveInt(firstParam(params.page)) ?? 1;

  const [coa, projectLabels, result] = await Promise.all([
    db
      .select({ code: accounts.code, name: accounts.name })
      .from(accounts)
      .orderBy(asc(accounts.code)),
    listJournalProjectLabels(),
    listJournals({ q, year, month, project, page, pageSize: 20 }),
  ]);

  const leafAccounts = coa.filter((a) => a.code.includes("-"));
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
    q || month || project || yearParam === "all" || (year != null && year !== currentYear),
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

      <Suspense fallback={null}>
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
        <CardContent className="space-y-4">
          {journals.map((j) => {
            const debit = j.lines.reduce((s, l) => s + l.debit, 0);
            const reversalId = reversalMap.get(j.id);
            const showReverse =
              !isJournalDeletable(j.sourceType) &&
              isJournalReversible(j) &&
              !reversalId;
            return (
              <div
                key={j.id}
                className="rounded-md border border-stone-200 p-4"
              >
                <div className="mb-2 flex flex-wrap items-start justify-between gap-2 text-sm">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{j.entryDate}</span>
                      {j.refNumber ? (
                        <span className="text-stone-500">· {j.refNumber}</span>
                      ) : null}
                      {j.sourceType ? (
                        <Badge
                          variant={
                            j.sourceType === "manual" ? "muted" : "default"
                          }
                        >
                          {j.sourceType}
                        </Badge>
                      ) : null}
                    </div>
                    {j.memo ? (
                      <p className="text-stone-600">{j.memo}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="text-stone-500">
                      {j.projectLabel ?? "—"} · {formatIdr(debit)}
                    </div>
                    {isJournalDeletable(j.sourceType) ? (
                      <DeleteJournalButton
                        journalId={j.id}
                        label={j.refNumber ?? j.memo ?? j.entryDate}
                      />
                    ) : null}
                    {showReverse ? (
                      <ReverseJournalButton
                        journalId={j.id}
                        label={j.refNumber ?? j.memo ?? j.entryDate}
                      />
                    ) : null}
                    {reversalId ? (
                      <Badge variant="muted">Reversed</Badge>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-1 text-xs text-stone-600">
                  <div className="grid grid-cols-[1fr_100px_100px] gap-2 font-medium text-stone-500">
                    <span>Account</span>
                    <span className="text-right">Debit</span>
                    <span className="text-right">Credit</span>
                  </div>
                  {j.lines.map((l) => (
                    <div
                      key={l.id}
                      className="grid grid-cols-[1fr_100px_100px] gap-2"
                    >
                      <span>
                        {l.account.code} {l.account.name}
                      </span>
                      <span className="text-right">
                        {l.debit ? formatIdr(l.debit) : ""}
                      </span>
                      <span className="text-right">
                        {l.credit ? formatIdr(l.credit) : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {journals.length === 0 ? (
            <p className="text-sm text-stone-500">
              {hasActiveFilters
                ? "No journals match these filters."
                : "No journals yet."}
            </p>
          ) : null}
          <Suspense fallback={null}>
            <JournalsPagination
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
