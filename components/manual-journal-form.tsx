"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { createManualJournalAction } from "@/lib/actions/journals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type AccountOption = { code: string; name: string };
type Line = { accountCode: string; debit: string; credit: string };

function todayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function emptyLines(accounts: AccountOption[]): Line[] {
  const first = accounts[0]?.code ?? "";
  const second = accounts[1]?.code ?? first;
  return [
    { accountCode: first, debit: "", credit: "" },
    { accountCode: second, debit: "", credit: "" },
  ];
}

export function ManualJournalForm({
  accounts,
  embedded = false,
  onSuccess,
}: {
  accounts: AccountOption[];
  embedded?: boolean;
  onSuccess?: () => void;
}) {
  const [entryDate, setEntryDate] = useState(todayIsoDate);
  const [lines, setLines] = useState<Line[]>(() => emptyLines(accounts));
  const [pending, setPending] = useState(false);

  const totals = useMemo(() => {
    const debit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
    const credit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
    return { debit, credit, balanced: debit === credit && debit > 0 };
  }, [lines]);

  const form = (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const fd = new FormData(event.currentTarget);
        fd.set("lines", JSON.stringify(lines));
        setPending(true);
        try {
          const result = await createManualJournalAction(fd);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success("Journal posted");
          setLines(emptyLines(accounts));
          setEntryDate(todayIsoDate());
          onSuccess?.();
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : "Failed to post journal",
          );
        } finally {
          setPending(false);
        }
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="entryDate">Date</Label>
          <Input
            id="entryDate"
            name="entryDate"
            type="date"
            required
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="refNumber">Ref</Label>
          <Input id="refNumber" name="refNumber" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="projectLabel">Project</Label>
          <Input id="projectLabel" name="projectLabel" />
        </div>
        <div className="space-y-2 md:col-span-3">
          <Label htmlFor="memo">Memo</Label>
          <Input id="memo" name="memo" />
        </div>
      </div>

      <div className="space-y-2">
        {lines.map((line, idx) => (
          <div
            key={idx}
            className="grid gap-2 md:grid-cols-[2fr_1fr_1fr_auto]"
          >
            <Select
              value={line.accountCode}
              onValueChange={(value) => {
                const next = [...lines];
                next[idx] = { ...line, accountCode: value };
                setLines(next);
              }}
            >
              <SelectTrigger className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.code} value={a.code}>
                    {a.code} — {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="number"
              placeholder="Debit"
              value={line.debit}
              onChange={(e) => {
                const next = [...lines];
                next[idx] = { ...line, debit: e.target.value, credit: "" };
                setLines(next);
              }}
            />
            <Input
              type="number"
              placeholder="Credit"
              value={line.credit}
              onChange={(e) => {
                const next = [...lines];
                next[idx] = { ...line, credit: e.target.value, debit: "" };
                setLines(next);
              }}
            />
            {lines.length > 2 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-10"
                onClick={() => setLines(lines.filter((_, i) => i !== idx))}
              >
                Remove
              </Button>
            ) : (
              <div className="hidden md:block" />
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setLines([
              ...lines,
              { accountCode: accounts[0]?.code ?? "", debit: "", credit: "" },
            ])
          }
        >
          Add line
        </Button>
        <div className="text-sm text-stone-600">
          Debit {totals.debit.toLocaleString("id-ID")} / Credit{" "}
          {totals.credit.toLocaleString("id-ID")}
          {totals.balanced ? " · balanced" : " · unbalanced"}
        </div>
        <Button type="submit" disabled={!totals.balanced || pending}>
          {pending ? "Posting…" : "Post journal"}
        </Button>
      </div>
    </form>
  );

  if (embedded) {
    return form;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manual journal</CardTitle>
      </CardHeader>
      <CardContent>{form}</CardContent>
    </Card>
  );
}
