"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { softDeleteCustomerAction } from "@/lib/actions/finance";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteCustomerButton({
  customerId,
  customerName,
}: {
  customerId: string;
  customerName: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirmDelete() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", customerId);
      const result = await softDeleteCustomerAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Customer deleted");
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
        Delete
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete customer?"
        description={`Soft-delete ${customerName}? Blocked if the customer still has any invoices.`}
        confirmLabel="Delete"
        pending={pending}
        onConfirm={confirmDelete}
      />
    </>
  );
}
