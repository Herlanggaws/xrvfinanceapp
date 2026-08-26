"use client";

import { useMemo, useState } from "react";
import { createManualJournalAction } from "@/lib/actions/journals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type AccountOption = { code: string; name: string };
type Line = { accountCode: string; debit: string; credit: string };

export function ManualJournalForm({ accounts }: { accounts: AccountOption[] }) {
  const [lines, setLines] = useState<Line[]>([
    { accountCode: "1100-99-0113", debit: "", credit: "" },
    { accountCode: "6100-99-0322", debit: "", credit: "" },
  ]);

  const totals = useMemo(() => {
    const debit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
    const credit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
    return { debit, credit, balanced: debit === credit && debit > 0 };
  }, [lines]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manual journal</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          action={async (fd) => {
            fd.set("lines", JSON.stringify(lines));
            await createManualJournalAction(fd);
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="entryDate">Date</Label>
              <Input id="entryDate" name="entryDate" type="date" required />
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
              <div key={idx} className="grid gap-2 md:grid-cols-[2fr_1fr_1fr]">
                <select
                  className="h-10 rounded-md border border-stone-300 px-2 text-sm"
                  value={line.accountCode}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...line, accountCode: e.target.value };
                    setLines(next);
                  }}
                >
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  placeholder="Debit"
                  value={line.debit}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...line, debit: e.target.value };
                    setLines(next);
                  }}
                />
                <Input
                  type="number"
                  placeholder="Credit"
                  value={line.credit}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...line, credit: e.target.value };
                    setLines(next);
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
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
            <Button type="submit" disabled={!totals.balanced}>
              Post journal
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
