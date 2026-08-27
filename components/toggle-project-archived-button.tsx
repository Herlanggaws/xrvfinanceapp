"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setProjectArchivedAction } from "@/lib/actions/projects";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ToggleProjectArchivedButton({
  projectId,
  projectCode,
  isArchived,
}: {
  projectId: string;
  projectCode: string;
  isArchived: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", projectId);
      fd.set("isArchived", isArchived ? "false" : "true");
      const result = await setProjectArchivedAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(isArchived ? "Project restored" : "Project archived");
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={isArchived ? "outline" : "destructive"}
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        {isArchived ? "Restore" : "Archive"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={isArchived ? "Restore project?" : "Archive project?"}
        description={
          isArchived
            ? `Restore ${projectCode} to the active list?`
            : `Archive ${projectCode}? Existing invoices keep the link; the project is hidden from active lists.`
        }
        confirmLabel={isArchived ? "Restore" : "Archive"}
        pending={pending}
        onConfirm={confirm}
      />
    </>
  );
}
