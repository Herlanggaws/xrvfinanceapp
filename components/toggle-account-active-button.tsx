"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setAccountActiveAction } from "@/lib/actions/accounts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ToggleAccountActiveButton({
  accountId,
  accountCode,
  isActive,
}: {
  accountId: string;
  accountCode: string;
  isActive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", accountId);
      fd.set("isActive", isActive ? "false" : "true");
      const result = await setAccountActiveAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(isActive ? "Account deactivated" : "Account reactivated");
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
        title={isActive ? "Deactivate account?" : "Reactivate account?"}
        description={
          isActive
            ? `Deactivate ${accountCode}? It will be hidden from new journal and bank pickers. Historical journals stay intact.`
            : `Reactivate ${accountCode} for posting?`
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        pending={pending}
        onConfirm={confirm}
      />
    </>
  );
}
