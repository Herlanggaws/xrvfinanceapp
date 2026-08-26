import { asc } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { listRecentJournals } from "@/lib/actions/journals";
import { formatIdr } from "@/lib/money";
import { ManualJournalForm } from "@/components/manual-journal-form";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function JournalsPage() {
  const [coa, journals] = await Promise.all([
    db
      .select({ code: accounts.code, name: accounts.name })
      .from(accounts)
      .orderBy(asc(accounts.code)),
    listRecentJournals(40),
  ]);

  const leafAccounts = coa.filter((a) => a.code.includes("-"));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Journals</h1>
        <p className="text-sm text-stone-500">Double-entry vouchers</p>
      </div>

      <ManualJournalForm accounts={leafAccounts} />

      <Card>
        <CardHeader>
          <CardTitle>Recent entries</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {journals.map((j) => {
            const debit = j.lines.reduce((s, l) => s + l.debit, 0);
            return (
              <div key={j.id} className="rounded-md border border-stone-200 p-4">
                <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                  <div>
                    <span className="font-medium">{j.entryDate}</span>
                    {j.refNumber ? (
                      <span className="text-stone-500"> · {j.refNumber}</span>
                    ) : null}
                  </div>
                  <div className="text-stone-500">
                    {j.projectLabel ?? "—"} · {formatIdr(debit)}
                  </div>
                </div>
                <div className="space-y-1 text-xs text-stone-600">
                  {j.lines.map((l) => (
                    <div key={l.id} className="grid grid-cols-[1fr_100px_100px] gap-2">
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
            <p className="text-sm text-stone-500">No journals yet.</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
