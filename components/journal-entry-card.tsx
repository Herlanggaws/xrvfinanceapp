import { formatIdr } from "@/lib/money";
import { isJournalDeletable } from "@/lib/services/journals";
import { DeleteJournalButton } from "@/components/delete-journal-button";
import { ReverseJournalButton } from "@/components/reverse-journal-button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type JournalLine = {
  id: string;
  debit: number;
  credit: number;
  account: { code: string; name: string };
};

type JournalEntryCardProps = {
  entry: {
    id: string;
    entryDate: string;
    refNumber: string | null;
    memo: string | null;
    projectLabel: string | null;
    sourceType: string | null;
  };
  lines: JournalLine[];
  amount: number;
  showReverse: boolean;
  isReversed: boolean;
};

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

function formatEntryDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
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

export function JournalEntryCard({
  entry,
  lines,
  amount,
  showReverse,
  isReversed,
}: JournalEntryCardProps) {
  const title = entry.memo?.trim() || entry.refNumber || "Journal entry";
  const label = entry.refNumber ?? entry.memo ?? entry.entryDate;
  const source = sourceLabel(entry.sourceType);
  const canDelete = isJournalDeletable(entry.sourceType);
  const hasActions = canDelete || showReverse;

  return (
    <article
      className={cn(
        "overflow-hidden rounded-lg border border-stone-200 bg-white",
        isReversed && "opacity-70",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 px-4 py-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
            <time dateTime={entry.entryDate} className="font-medium text-stone-700">
              {formatEntryDate(entry.entryDate)}
            </time>
            {entry.refNumber ? (
              <>
                <span aria-hidden>·</span>
                <span className="font-mono text-stone-600">{entry.refNumber}</span>
              </>
            ) : null}
            {source ? (
              <Badge
                variant={entry.sourceType === "manual" ? "muted" : "default"}
              >
                {source}
              </Badge>
            ) : null}
            {isReversed ? <Badge variant="warning">Reversed</Badge> : null}
          </div>
          <h3 className="truncate text-sm font-semibold text-stone-900">
            {title}
          </h3>
          {entry.projectLabel ? (
            <p className="text-xs text-stone-500">
              Project · {entry.projectLabel}
            </p>
          ) : null}
        </div>
        <div className="text-right">
          <div className="text-base font-semibold tabular-nums text-stone-900">
            {formatIdr(amount)}
          </div>
          <div className="text-xs text-stone-500">Total</div>
        </div>
      </div>

      <div className="px-4 py-3">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="text-xs text-stone-500">
                <th className="pb-2 text-left font-medium">Account</th>
                <th className="w-32 pb-2 text-right font-medium">Debit</th>
                <th className="w-32 pb-2 text-right font-medium">Credit</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id} className="border-t border-stone-100">
                  <td className="py-1.5 pr-3">
                    <span className="font-mono text-xs text-stone-500">
                      {line.account.code}
                    </span>{" "}
                    <span className="text-stone-800">{line.account.name}</span>
                  </td>
                  <td className="py-1.5 text-right tabular-nums text-stone-800">
                    {line.debit ? formatIdr(line.debit) : (
                      <span className="text-stone-300">—</span>
                    )}
                  </td>
                  <td className="py-1.5 text-right tabular-nums text-stone-800">
                    {line.credit ? formatIdr(line.credit) : (
                      <span className="text-stone-300">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {hasActions ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-100 bg-stone-50 px-4 py-2">
          {canDelete ? (
            <DeleteJournalButton journalId={entry.id} label={label} />
          ) : null}
          {showReverse ? (
            <ReverseJournalButton journalId={entry.id} label={label} />
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
