import { formatIdr } from "@/lib/money";
import {
  EditBankRuleDialog,
  type BankRuleFormRow,
} from "@/components/edit-bank-rule-dialog";
import { ReviewApproveButton } from "@/components/review-approve-button";
import { ReviewRejectDialog } from "@/components/review-reject-dialog";
import { Badge } from "@/components/ui/badge";

type Option = { id: string; name: string };

export type ReviewRuleProposal = BankRuleFormRow & {
  bankName: string | null;
  customerName: string | null;
  proposalReason: string | null;
  proposer: string;
};

function describeAmountRange(rule: ReviewRuleProposal): string | null {
  if (rule.amountMin == null && rule.amountMax == null) return null;
  const min = rule.amountMin == null ? "…" : formatIdr(rule.amountMin);
  const max = rule.amountMax == null ? "…" : formatIdr(rule.amountMax);
  return `${min} – ${max}`;
}

export function ReviewRuleItem({
  rule,
  banks,
  customers,
}: {
  rule: ReviewRuleProposal;
  banks: Option[];
  customers: Option[];
}) {
  const amountRange = describeAmountRange(rule);

  return (
    <div className="grid gap-3 rounded-md border border-stone-200 p-4 md:grid-cols-[1fr_auto]">
      <div className="space-y-1">
        <div className="font-mono text-sm">{rule.pattern}</div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <span>{rule.matchType}</span>
          <span>
            {rule.bankName ?? "All banks"} · {rule.side ?? "CR/DB"}
          </span>
          {amountRange ? <span>{amountRange}</span> : null}
          <Badge>{rule.category}</Badge>
          {rule.customerName ? <span>{rule.customerName}</span> : null}
        </div>
        <div className="text-xs text-stone-500">
          by {rule.proposer}
          {rule.proposalReason ? ` — ${rule.proposalReason}` : ""}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ReviewApproveButton kind="rule" id={rule.id} />
        <EditBankRuleDialog rule={rule} banks={banks} customers={customers} />
        <ReviewRejectDialog kind="rule" id={rule.id} summary={`Rule "${rule.pattern}"`} />
      </div>
    </div>
  );
}
