import Link from "next/link";
import { Suspense } from "react";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { createInvoiceAction } from "@/lib/actions/finance";
import { listInvoiceYears, listInvoices } from "@/lib/services/invoices";
import { formatIdr } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToastActionForm } from "@/components/toast-action-form";
import {
  InvoicesFilters,
  InvoicesPagination,
} from "@/components/invoices-filters";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    year?: string;
    voided?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const now = new Date();
  const defaultYear = now.getFullYear();

  const q = params.q?.trim() || undefined;
  const status =
    params.status === "L" || params.status === "BL" ? params.status : undefined;
  const yearParam = params.year;
  const year =
    yearParam === "all"
      ? undefined
      : yearParam
        ? Number(yearParam)
        : defaultYear;
  const includeVoided = params.voided === "include";
  const page = Math.max(1, Number(params.page ?? "1") || 1);

  const [customerRows, yearRows, listed] = await Promise.all([
    db.select().from(customers).orderBy(asc(customers.name)),
    listInvoiceYears(),
    listInvoices({
      q,
      paymentStatus: status,
      year: year != null && Number.isFinite(year) ? year : undefined,
      includeVoided,
      page,
      pageSize: 25,
    }),
  ]);

  const years =
    yearRows.length > 0
      ? yearRows
      : [defaultYear, defaultYear - 1, defaultYear - 2];

  const { items: invoiceRows, total, pageSize } = listed;

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Invoices</h1>
          <p className="text-sm text-stone-500">Sales invoices and AR status</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Create invoice</CardTitle>
        </CardHeader>
        <CardContent>
          <ToastActionForm
            action={createInvoiceAction}
            successMessage="Invoice created"
            resetOnSuccess
            className="grid gap-4 md:grid-cols-3"
          >
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="invoiceNumber">Invoice number</Label>
              <Input
                id="invoiceNumber"
                name="invoiceNumber"
                required
                placeholder="INV/01012026/XRV - Client"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customerId">Customer</Label>
              <select
                id="customerId"
                name="customerId"
                required
                className="flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="">Select…</option>
                {customerRows.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="year">Year</Label>
              <Input
                id="year"
                name="year"
                type="number"
                defaultValue={now.getFullYear()}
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
                defaultValue={now.getMonth() + 1}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="amount">Amount (IDR)</Label>
              <Input id="amount" name="amount" type="number" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cost">Cost (IDR)</Label>
              <Input id="cost" name="cost" type="number" defaultValue={0} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="orderStatus">Order status</Label>
              <select
                id="orderStatus"
                name="orderStatus"
                className="flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm"
                defaultValue="NEW"
              >
                <option value="NEW">NEW</option>
                <option value="REPEAT">REPEAT</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="projectCode">Project code</Label>
              <Input
                id="projectCode"
                name="projectCode"
                placeholder="MILIKIRUMAH"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="completedAt">Completed date</Label>
              <Input id="completedAt" name="completedAt" type="date" />
            </div>
            <div className="space-y-2 md:col-span-3">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" name="notes" />
            </div>
            <Button type="submit">Create invoice</Button>
          </ToastActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invoice list</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Suspense fallback={null}>
            <InvoicesFilters years={years} defaultYear={defaultYear} />
          </Suspense>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Invoice</th>
                  <th className="py-2 pr-3 font-medium">Customer</th>
                  <th className="py-2 pr-3 font-medium">Period</th>
                  <th className="py-2 pr-3 font-medium">Amount</th>
                  <th className="py-2 pr-3 font-medium">Paid</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {invoiceRows.map((inv) => (
                  <tr key={inv.id} className="border-b border-stone-100">
                    <td className="py-3 pr-3">
                      <div className="font-medium">{inv.invoiceNumber}</div>
                      {inv.isVoided ? (
                        <Badge variant="warning">Voided</Badge>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3">{inv.customer?.name}</td>
                    <td className="py-3 pr-3">
                      {inv.year}-{String(inv.month).padStart(2, "0")}
                    </td>
                    <td className="py-3 pr-3">{formatIdr(inv.amount)}</td>
                    <td className="py-3 pr-3">{formatIdr(inv.amountPaid)}</td>
                    <td className="py-3 pr-3">
                      <Badge
                        variant={
                          inv.paymentStatus === "L" ? "success" : "warning"
                        }
                      >
                        {inv.paymentStatus}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/dashboard/invoices/${inv.id}`}>Open</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {invoiceRows.length === 0 ? (
            <p className="text-sm text-stone-500">No invoices match filters.</p>
          ) : null}
          <Suspense fallback={null}>
            <InvoicesPagination
              page={page}
              pageSize={pageSize}
              total={total}
            />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
