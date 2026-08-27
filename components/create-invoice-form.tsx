"use client";

import { useState } from "react";
import { createInvoiceAction } from "@/lib/actions/finance";
import { InfoTooltip } from "@/components/info-tooltip";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CustomerOption = { id: string; name: string };

function todayParts() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function CreateInvoiceForm({
  customers,
  onSuccess,
}: {
  customers: CustomerOption[];
  onSuccess?: () => void;
}) {
  const defaults = todayParts();
  const [customerId, setCustomerId] = useState("");
  const [orderStatus, setOrderStatus] = useState("NEW");

  return (
    <ToastActionForm
      action={createInvoiceAction}
      successMessage="Invoice created"
      resetOnSuccess
      onSuccess={onSuccess}
      className="grid gap-4 md:grid-cols-3"
    >
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="orderStatus" value={orderStatus} />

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
        <Select value={customerId} onValueChange={setCustomerId} required>
          <SelectTrigger id="customerId">
            <SelectValue placeholder="Select…" />
          </SelectTrigger>
          <SelectContent>
            {customers.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="year">Year</Label>
        <Input
          id="year"
          name="year"
          type="number"
          defaultValue={defaults.year}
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
          defaultValue={defaults.month}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="amount">Amount (IDR)</Label>
        <Input id="amount" name="amount" type="number" required />
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <Label htmlFor="cost">Cost (IDR)</Label>
          <InfoTooltip
            label="About Cost"
            content="Biaya yang dikeluarkan untuk mengerjakan invoice/project ini (HPP / cost of delivery). Dipakai untuk estimasi margin di level invoice dan export CSV. Tidak otomatis membuat jurnal COGS — P&L project tetap dari jurnal akun 51/61."
          />
        </div>
        <Input id="cost" name="cost" type="number" defaultValue={0} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="orderStatus">Order status</Label>
        <Select value={orderStatus} onValueChange={setOrderStatus}>
          <SelectTrigger id="orderStatus">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="NEW">NEW</SelectItem>
            <SelectItem value="REPEAT">REPEAT</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="projectCode">Project code</Label>
        <Input id="projectCode" name="projectCode" placeholder="MILIKIRUMAH" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="completedAt">Completed date</Label>
        <Input id="completedAt" name="completedAt" type="date" />
      </div>
      <div className="space-y-2 md:col-span-3">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" />
      </div>
      <Button type="submit" disabled={!customerId}>
        Create invoice
      </Button>
    </ToastActionForm>
  );
}
