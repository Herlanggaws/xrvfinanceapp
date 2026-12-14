"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { approveProposalAction } from "@/lib/actions/review";
import type { ReviewKind } from "@/lib/services/review";
import { Button } from "@/components/ui/button";

export function ReviewApproveButton({
  kind,
  id,
}: {
  kind: ReviewKind;
  id: string;
}) {
  const [pending, startTransition] = useTransition();

  function approve() {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("kind", kind);
      formData.set("id", id);

      const result = await approveProposalAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.warning) {
        toast.warning(result.warning);
        return;
      }
      toast.success("Approved");
    });
  }

  return (
    <Button type="button" size="sm" disabled={pending} onClick={approve}>
      {pending ? "Approving…" : "Approve"}
    </Button>
  );
}
