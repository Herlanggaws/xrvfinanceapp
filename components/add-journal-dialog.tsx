"use client";

import { useState } from "react";
import { ManualJournalForm } from "@/components/manual-journal-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type AccountOption = { code: string; name: string };

export function AddJournalDialog({ accounts }: { accounts: AccountOption[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add journal</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manual journal</DialogTitle>
          <DialogDescription>
            Post a balanced double-entry voucher.
          </DialogDescription>
        </DialogHeader>
        <ManualJournalForm
          accounts={accounts}
          embedded
          onSuccess={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
