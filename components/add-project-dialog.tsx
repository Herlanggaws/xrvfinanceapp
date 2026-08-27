"use client";

import { useState } from "react";
import { createProjectAction } from "@/lib/actions/projects";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CustomerOption = { id: string; name: string };

export function AddProjectDialog({
  customers,
}: {
  customers: CustomerOption[];
}) {
  const [open, setOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add project</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add project</DialogTitle>
          <DialogDescription>
            Pre-create a project code. Invoices can also auto-create projects.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={createProjectAction}
          successMessage="Project created"
          resetOnSuccess
          className="grid gap-4"
          onSuccess={() => {
            setCustomerId("");
            setOpen(false);
          }}
        >
          <input type="hidden" name="customerId" value={customerId} />
          <div className="space-y-2">
            <Label htmlFor="add-project-code">Code</Label>
            <Input id="add-project-code" name="code" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-project-name">Name</Label>
            <Input id="add-project-name" name="name" required />
          </div>
          <div className="space-y-2">
            <Label>Customer</Label>
            <Select
              value={customerId || "none"}
              onValueChange={(v) => setCustomerId(v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Optional" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {customers.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit">Save</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
