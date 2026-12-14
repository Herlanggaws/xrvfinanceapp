import { ReviewApproveAllButton } from "@/components/review-approve-all-button";
import { ReviewBankItem } from "@/components/review-bank-item";
import { ReviewJournalItem } from "@/components/review-journal-item";
import { ReviewRuleItem } from "@/components/review-rule-item";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listLeafAccountsForPicker } from "@/lib/services/accounts";
import { listBankAccounts } from "@/lib/services/bank";
import { listCustomers } from "@/lib/services/customers";
import { listOpenInvoiceOptions, listPendingReview } from "@/lib/services/review";

export const dynamic = "force-dynamic";

function QueueCard({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
        <CardTitle>{title}</CardTitle>
        <Badge variant="warning">{count} pending</Badge>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

export default async function ReviewPage() {
  const [pending, invoices, accounts, banks, customers] = await Promise.all([
    listPendingReview(),
    listOpenInvoiceOptions(),
    listLeafAccountsForPicker(),
    listBankAccounts({ includeInactive: true }),
    listCustomers({ pageSize: 500 }),
  ]);

  const totalPending =
    pending.bank.length + pending.journals.length + pending.rules.length;
  const bankOptions = banks.map((bank) => ({ id: bank.id, name: bank.name }));
  const customerOptions = customers.items.map((customer) => ({
    id: customer.id,
    name: customer.name,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Review</h1>
          <p className="text-sm text-stone-500">
            Proposals from Claude and bank rules. Nothing is booked until you
            approve it.
          </p>
        </div>
        {totalPending > 0 ? (
          <ReviewApproveAllButton totalPending={totalPending} />
        ) : null}
      </div>

      {totalPending === 0 ? (
        <EmptyState
          title="Nothing to review."
          description="New proposals from imports, rules, and Claude show up here."
        />
      ) : null}

      <QueueCard title="Bank categorizations" count={pending.bank.length}>
        {pending.bank.map((proposal) => (
          <ReviewBankItem
            key={proposal.id}
            proposal={proposal}
            invoices={invoices}
          />
        ))}
      </QueueCard>

      <QueueCard title="Journals" count={pending.journals.length}>
        {pending.journals.map((proposal) => (
          <ReviewJournalItem
            key={proposal.id}
            proposal={proposal}
            accounts={accounts}
          />
        ))}
      </QueueCard>

      <QueueCard title="Bank rules" count={pending.rules.length}>
        {pending.rules.map((rule) => (
          <ReviewRuleItem
            key={rule.id}
            rule={rule}
            banks={bankOptions}
            customers={customerOptions}
          />
        ))}
      </QueueCard>
    </div>
  );
}
