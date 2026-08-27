"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { voidInvoiceAction } from "@/lib/actions/finance";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function VoidInvoiceButton({
  invoiceId,
  invoiceNumber,
}: {
  invoiceId: string;
  invoiceNumber: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirmVoid() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("invoiceId", invoiceId);
      const result = await voidInvoiceAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Invoice voided");
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        Void invoice
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Void invoice?"
        description={`Void ${invoiceNumber}? The invoice will be marked voided and the issue journal will be reversed. Remove all payments first if any exist.`}
        confirmLabel="Void invoice"
        pending={pending}
        onConfirm={confirmVoid}
      />
    </>
  );
}
