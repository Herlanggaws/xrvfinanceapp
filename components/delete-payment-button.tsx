"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deletePaymentAction } from "@/lib/actions/finance";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatIdr } from "@/lib/money";

export function DeletePaymentButton({
  paymentId,
  invoiceId,
  amount,
  taxWithheld = 0,
  paidAt,
}: {
  paymentId: string;
  invoiceId: string;
  amount: number;
  taxWithheld?: number;
  paidAt: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const settlement = amount + taxWithheld;
  const settlementLabel =
    taxWithheld > 0
      ? `${formatIdr(settlement)} (bank ${formatIdr(amount)} + PPh ${formatIdr(taxWithheld)})`
      : formatIdr(amount);

  function confirmDelete() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("paymentId", paymentId);
      fd.set("invoiceId", invoiceId);
      const result = await deletePaymentAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Payment removed");
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        Remove
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Remove payment?"
        description={`Remove payment of ${settlementLabel} on ${paidAt}? The payment journal will be reversed and outstanding AR will be restored.`}
        confirmLabel="Remove payment"
        pending={pending}
        onConfirm={confirmDelete}
      />
    </>
  );
}
