"use client";

import { useState } from "react";
import { rejectProposalAction } from "@/lib/actions/review";
import { MAX_REASON_LENGTH } from "@/lib/proposals";
import type { ReviewKind } from "@/lib/services/review";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ReviewRejectDialog({
  kind,
  id,
  summary,
}: {
  kind: ReviewKind;
  id: string;
  summary: string;
}) {
  const [open, setOpen] = useState(false);
  const reasonId = `reject-reason-${id}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Reject
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject proposal</DialogTitle>
          <DialogDescription>
            {summary}. The reason is stored so the agent sees why it was
            rejected.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={rejectProposalAction}
          successMessage="Rejected"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <div className="space-y-2">
            <Label htmlFor={reasonId}>Reason</Label>
            <Textarea
              id={reasonId}
              name="reason"
              required
              maxLength={MAX_REASON_LENGTH}
              placeholder="Why is this wrong?"
            />
          </div>
          <Button type="submit" variant="destructive">
            Reject
          </Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
