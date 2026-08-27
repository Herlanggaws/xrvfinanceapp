"use client";

import { useState } from "react";
import { updateProjectAction } from "@/lib/actions/projects";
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

type ProjectRow = {
  id: string;
  code: string;
  name: string;
  customerId: string | null;
};

export function EditProjectDialog({
  project,
  customers,
}: {
  project: ProjectRow;
  customers: CustomerOption[];
}) {
  const [open, setOpen] = useState(false);
  const [customerId, setCustomerId] = useState(project.customerId ?? "");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setCustomerId(project.customerId ?? "");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Rename
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit project</DialogTitle>
          <DialogDescription>
            Code {project.code} is fixed. Rename or reassign customer.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={updateProjectAction}
          successMessage="Project updated"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="id" value={project.id} />
          <input type="hidden" name="customerId" value={customerId} />
          <div className="space-y-2">
            <Label>Code</Label>
            <Input value={project.code} disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-project-name-${project.id}`}>Name</Label>
            <Input
              id={`edit-project-name-${project.id}`}
              name="name"
              defaultValue={project.name}
              required
            />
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
          <Button type="submit">Update</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
