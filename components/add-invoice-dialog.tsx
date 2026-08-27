"use client";

import { useState } from "react";
import { CreateInvoiceForm } from "@/components/create-invoice-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type CustomerOption = { id: string; name: string };

export function AddInvoiceDialog({
  customers,
}: {
  customers: CustomerOption[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Create invoice</Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Create invoice</DialogTitle>
          <DialogDescription>
            Post a new sales invoice and AR entry.
          </DialogDescription>
        </DialogHeader>
        <CreateInvoiceForm
          customers={customers}
          onSuccess={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
