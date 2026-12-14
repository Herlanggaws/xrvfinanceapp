import Link from "next/link";
import { formatIdr } from "@/lib/money";
import { AUTO_POST_MIN_APPROVALS } from "@/lib/bank-rules";
import { listBankAccounts } from "@/lib/services/bank";
import { listBankRules } from "@/lib/services/bank-rules";
import { listCustomers } from "@/lib/services/customers";
import { EditBankRuleDialog } from "@/components/edit-bank-rule-dialog";
import { ToggleBankRuleActiveButton } from "@/components/toggle-bank-rule-active-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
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

type BankRuleListItem = Awaited<ReturnType<typeof listBankRules>>[number];

function formatAmountRange(rule: BankRuleListItem) {
  if (rule.amountMin == null && rule.amountMax == null) return "—";
  const min = rule.amountMin == null ? "…" : formatIdr(rule.amountMin);
  const max = rule.amountMax == null ? "…" : formatIdr(rule.amountMax);
  return `${min} – ${max}`;
}

export default async function BankRulesPage() {
  const [rules, banks, customers] = await Promise.all([
    listBankRules(),
    listBankAccounts({ includeInactive: true }),
    listCustomers({ pageSize: 500 }),
  ]);

  const bankOptions = banks.map((bank) => ({ id: bank.id, name: bank.name }));
  const customerOptions = customers.items.map((customer) => ({
    id: customer.id,
    name: customer.name,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Bank rules</h1>
          <p className="text-sm text-stone-500">
            Matched on import: the highest priority rule fills a proposed
            category. Rules never post a journal unless auto post is on and the
            rule has {AUTO_POST_MIN_APPROVALS}+ approvals.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/dashboard/bank">Back to bank</Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>All rules</CardTitle>
          {rules.length > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {rules.length} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent>
          {rules.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Priority</TableHead>
                  <TableHead>Match</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Auto post</TableHead>
                  <TableHead className="text-right">Hits</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[200px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule) => (
                  <TableRow key={rule.id}>
                    <TableCell>{rule.priority}</TableCell>
                    <TableCell>
                      <div className="font-mono text-xs">{rule.pattern}</div>
                      <div className="text-xs text-stone-500">
                        {rule.matchType}
                      </div>
                    </TableCell>
                    <TableCell className="text-stone-600">
                      {rule.bankAccountName ?? "All banks"} ·{" "}
                      {rule.side ?? "CR/DB"}
                    </TableCell>
                    <TableCell className="text-stone-600">
                      {formatAmountRange(rule)}
                    </TableCell>
                    <TableCell>
                      <Badge>{rule.category}</Badge>
                      {rule.customerName ? (
                        <div className="text-xs text-stone-500">
                          {rule.customerName}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-stone-600">
                      {rule.autoPost
                        ? `On · ${rule.approvedCount}/${AUTO_POST_MIN_APPROVALS} approved`
                        : `Off · ${rule.approvedCount} approved`}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {rule.hitCount}
                    </TableCell>
                    <TableCell>
                      {rule.active ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="warning">Inactive</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <EditBankRuleDialog
                          rule={rule}
                          banks={bankOptions}
                          customers={customerOptions}
                        />
                        <ToggleBankRuleActiveButton
                          ruleId={rule.id}
                          pattern={rule.pattern}
                          isActive={rule.active}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              title="No bank rules yet."
              description="Run scripts/seed-bank-rules.ts (dry-run first) to build the initial rules."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
