import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, bankTransactions, invoices } from "@/db/schema";
import {
  categorizeBankTxnAction,
  getUnreconciledCount,
  importBankTransactionsAction,
} from "@/lib/actions/bank";
import { formatIdr } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToastActionForm } from "@/components/toast-action-form";

export default async function BankPage() {
  const [banks, txnRows, openInvoices, unreconciled] = await Promise.all([
    db.select().from(bankAccounts).orderBy(bankAccounts.name),
    db
      .select()
      .from(bankTransactions)
      .orderBy(desc(bankTransactions.txnDate))
      .limit(100),
    db.query.invoices.findMany({
      where: eq(invoices.paymentStatus, "BL"),
      with: { customer: true },
      limit: 100,
    }),
    getUnreconciledCount(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Bank</h1>
        <p className="text-sm text-stone-500">
          Import mutasi and match payments · {unreconciled} unreconciled
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Import transactions</CardTitle>
          <CardDescription>
            Paste CSV/TSV lines: date, description, amount, side (CR/DB)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ToastActionForm
            action={importBankTransactionsAction}
            successMessage="Import complete"
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="bankAccountId">Bank account</Label>
              <select
                id="bankAccountId"
                name="bankAccountId"
                required
                className="flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm"
              >
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="csv">Rows</Label>
              <Textarea
                id="csv"
                name="csv"
                rows={8}
                placeholder={
                  "2026-01-06\tINV payment Miliki Rumah\t16680000\tCR"
                }
                required
              />
            </div>
            <Button type="submit">Import</Button>
          </ToastActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent transactions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {txnRows.map((txn) => (
            <div
              key={txn.id}
              className="grid gap-3 rounded-md border border-stone-200 p-4 md:grid-cols-[1fr_120px_100px_1fr]"
            >
              <div>
                <div className="text-sm font-medium">{txn.description}</div>
                <div className="text-xs text-stone-500">{txn.txnDate}</div>
              </div>
              <div className="text-sm font-medium">{formatIdr(txn.amount)}</div>
              <Badge variant={txn.side === "CR" ? "success" : "muted"}>
                {txn.side}
              </Badge>
              <ToastActionForm
                action={categorizeBankTxnAction}
                successMessage="Saved"
                className="flex flex-wrap gap-2"
              >
                <input type="hidden" name="id" value={txn.id} />
                <select
                  name="category"
                  defaultValue={txn.category}
                  className="h-8 rounded-md border border-stone-300 px-2 text-xs"
                >
                  <option value="uncategorized">uncategorized</option>
                  <option value="invoice_payment">invoice_payment</option>
                  <option value="transfer">transfer</option>
                  <option value="fee">fee</option>
                  <option value="cogs">cogs</option>
                  <option value="interest">interest</option>
                  <option value="tax">tax</option>
                  <option value="other">other</option>
                </select>
                <select
                  name="matchedInvoiceId"
                  defaultValue={txn.matchedInvoiceId ?? ""}
                  className="h-8 max-w-[220px] rounded-md border border-stone-300 px-2 text-xs"
                >
                  <option value="">Match invoice…</option>
                  {openInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} · {inv.customer?.name}
                    </option>
                  ))}
                </select>
                <Button type="submit" size="sm" variant="secondary">
                  Save
                </Button>
              </ToastActionForm>
            </div>
          ))}
          {txnRows.length === 0 ? (
            <p className="text-sm text-stone-500">No bank transactions yet.</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
