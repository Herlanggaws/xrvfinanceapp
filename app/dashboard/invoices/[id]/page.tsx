import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, invoices } from "@/db/schema";
import { recordPaymentAction } from "@/lib/actions/finance";
import { formatIdr } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToastActionForm } from "@/components/toast-action-form";
import { VoidInvoiceButton } from "@/components/void-invoice-button";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, id),
    with: {
      customer: true,
      project: true,
      payments: {
        orderBy: (p, { desc }) => [desc(p.paidAt)],
        with: { bankAccount: true },
      },
    },
  });

  if (!invoice) notFound();

  const banks = await db.select().from(bankAccounts);
  const remaining = invoice.amount - invoice.amountPaid;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{invoice.invoiceNumber}</h1>
          <p className="text-sm text-stone-500">{invoice.customer?.name}</p>
        </div>
        <Badge variant={invoice.paymentStatus === "L" ? "success" : "warning"}>
          {invoice.paymentStatus}
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Amount</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-semibold">
            {formatIdr(invoice.amount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Paid</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-semibold">
            {formatIdr(invoice.amountPaid)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Remaining</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-semibold">
            {formatIdr(remaining)}
          </CardContent>
        </Card>
      </div>

      {invoice.notes ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Notes</CardTitle>
          </CardHeader>
          <CardContent className="text-sm whitespace-pre-wrap">
            {invoice.notes}
          </CardContent>
        </Card>
      ) : null}

      {!invoice.isVoided && remaining > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Record payment</CardTitle>
          </CardHeader>
          <CardContent>
            <ToastActionForm
              action={recordPaymentAction}
              successMessage="Payment recorded"
              className="grid gap-4 md:grid-cols-4"
            >
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <div className="space-y-2">
                <Label htmlFor="amount">Amount</Label>
                <Input
                  id="amount"
                  name="amount"
                  type="number"
                  defaultValue={remaining}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="paidAt">Paid at</Label>
                <Input id="paidAt" name="paidAt" type="date" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bankAccountId">Bank</Label>
                <select
                  id="bankAccountId"
                  name="bankAccountId"
                  className="flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="">—</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button type="submit">Save payment</Button>
              </div>
            </ToastActionForm>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Payments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {invoice.payments.length === 0 ? (
            <p className="text-sm text-stone-500">No payments yet.</p>
          ) : (
            invoice.payments.map((p) => (
              <div
                key={p.id}
                className="flex justify-between border-b border-stone-100 py-2 text-sm"
              >
                <span>
                  {p.paidAt} · {p.bankAccount?.name ?? "—"}
                </span>
                <span className="font-medium">{formatIdr(p.amount)}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {!invoice.isVoided ? (
        <VoidInvoiceButton
          invoiceId={invoice.id}
          invoiceNumber={invoice.invoiceNumber}
        />
      ) : null}
    </div>
  );
}
