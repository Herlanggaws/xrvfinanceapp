import { notFound } from "next/navigation";
import { asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, customers, invoices } from "@/db/schema";
import { recordPaymentAction, updateInvoiceAction } from "@/lib/actions/finance";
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
import { DeletePaymentButton } from "@/components/delete-payment-button";
import { ToastActionForm } from "@/components/toast-action-form";
import { VoidInvoiceButton } from "@/components/void-invoice-button";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [invoice, banks, customerList] = await Promise.all([
    db.query.invoices.findFirst({
      where: eq(invoices.id, id),
      with: {
        customer: true,
        project: true,
        payments: {
          orderBy: (p, { desc }) => [desc(p.paidAt)],
          with: { bankAccount: true },
        },
      },
    }),
    db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.isActive, true)),
    db
      .select({ id: customers.id, name: customers.name })
      .from(customers)
      .where(isNull(customers.deletedAt))
      .orderBy(asc(customers.name)),
  ]);

  if (!invoice) notFound();

  const remaining = invoice.amount - invoice.amountPaid;
  const canEdit = !invoice.isVoided && invoice.amountPaid === 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{invoice.invoiceNumber}</h1>
          <p className="text-sm text-stone-500">{invoice.customer?.name}</p>
        </div>
        <div className="flex gap-2">
          {invoice.isVoided ? (
            <Badge variant="muted">Voided</Badge>
          ) : null}
          <Badge variant={invoice.paymentStatus === "L" ? "success" : "warning"}>
            {invoice.paymentStatus}
          </Badge>
        </div>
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

      {canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit invoice</CardTitle>
          </CardHeader>
          <CardContent>
            <ToastActionForm
              action={updateInvoiceAction}
              successMessage="Invoice updated"
              className="grid gap-4 md:grid-cols-3"
            >
              <input type="hidden" name="id" value={invoice.id} />
              <div className="space-y-2">
                <Label htmlFor="customerId">Customer</Label>
                <select
                  id="customerId"
                  name="customerId"
                  defaultValue={invoice.customerId}
                  className="flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm"
                  required
                >
                  {customerList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="amount">Amount</Label>
                <Input
                  id="amount"
                  name="amount"
                  type="number"
                  defaultValue={invoice.amount}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cost">Cost</Label>
                <Input
                  id="cost"
                  name="cost"
                  type="number"
                  defaultValue={invoice.cost}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="year">Year</Label>
                <Input
                  id="year"
                  name="year"
                  type="number"
                  defaultValue={invoice.year}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="month">Month</Label>
                <Input
                  id="month"
                  name="month"
                  type="number"
                  min={1}
                  max={12}
                  defaultValue={invoice.month}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="completedAt">Completed at</Label>
                <Input
                  id="completedAt"
                  name="completedAt"
                  type="date"
                  defaultValue={invoice.completedAt ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="projectCode">Project code</Label>
                <Input
                  id="projectCode"
                  name="projectCode"
                  defaultValue={invoice.project?.code ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="orderStatus">Order status</Label>
                <select
                  id="orderStatus"
                  name="orderStatus"
                  defaultValue={invoice.orderStatus}
                  className="flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="NEW">NEW</option>
                  <option value="REPEAT">REPEAT</option>
                </select>
              </div>
              <div className="space-y-2 md:col-span-3">
                <Label htmlFor="notes">Notes</Label>
                <Input
                  id="notes"
                  name="notes"
                  defaultValue={invoice.notes ?? ""}
                />
              </div>
              <div className="md:col-span-3">
                <Button type="submit">Save changes</Button>
              </div>
            </ToastActionForm>
          </CardContent>
        </Card>
      ) : null}

      {invoice.notes && !canEdit ? (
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
                className="flex items-center justify-between gap-4 border-b border-stone-100 py-2 text-sm"
              >
                <span>
                  {p.paidAt} · {p.bankAccount?.name ?? "—"}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-medium">{formatIdr(p.amount)}</span>
                  {!invoice.isVoided ? (
                    <DeletePaymentButton
                      paymentId={p.id}
                      invoiceId={invoice.id}
                      amount={p.amount}
                      paidAt={p.paidAt}
                    />
                  ) : null}
                </div>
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
