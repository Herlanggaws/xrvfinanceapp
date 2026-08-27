"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setBankAccountActiveAction } from "@/lib/actions/bank-accounts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ToggleBankAccountActiveButton({
  bankId,
  bankCode,
  isActive,
}: {
  bankId: string;
  bankCode: string;
  isActive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", bankId);
      fd.set("isActive", isActive ? "false" : "true");
      const result = await setBankAccountActiveAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        isActive ? "Bank account deactivated" : "Bank account reactivated",
      );
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={isActive ? "destructive" : "outline"}
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        {isActive ? "Deactivate" : "Reactivate"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={isActive ? "Deactivate bank account?" : "Reactivate bank account?"}
        description={
          isActive
            ? `Deactivate ${bankCode}? It will be hidden from payment and import pickers.`
            : `Reactivate ${bankCode}?`
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        pending={pending}
        onConfirm={confirm}
      />
    </>
  );
}
