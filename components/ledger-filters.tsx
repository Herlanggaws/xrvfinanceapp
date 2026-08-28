"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const MONTHS = [
  { value: "1", label: "Jan" },
  { value: "2", label: "Feb" },
  { value: "3", label: "Mar" },
  { value: "4", label: "Apr" },
  { value: "5", label: "May" },
  { value: "6", label: "Jun" },
  { value: "7", label: "Jul" },
  { value: "8", label: "Aug" },
  { value: "9", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
];

export type LedgerAccountOption = {
  code: string;
  name: string;
};

export function LedgerFilters({
  accounts,
  years,
  defaultYear,
}: {
  accounts: LedgerAccountOption[];
  years: number[];
  defaultYear: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentAccount = searchParams.get("account") ?? "";
  const yearFromUrl = searchParams.get("year");
  const currentYear = yearFromUrl ?? String(defaultYear);
  const currentMonth = searchParams.get("month") ?? "all";
  const modeParam = searchParams.get("mode");
  const currentMode = modeParam === "period" ? "period" : "cumulative";

  function pushParams(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value == null || value === "" || value === "all") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname);
    });
  }

  return (
    <div className={`space-y-4 ${isPending ? "opacity-70" : ""}`}>
      <Tabs
        value={currentMode}
        onValueChange={(value) =>
          pushParams({ mode: value === "cumulative" ? null : value })
        }
      >
        <TabsList>
          <TabsTrigger value="cumulative">Kumulatif</TabsTrigger>
          <TabsTrigger value="period">Periode saja</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1 space-y-2">
          <Label htmlFor="ledger-account">COA</Label>
          <Select
            value={currentAccount || "__none__"}
            onValueChange={(value) =>
              pushParams({ account: value === "__none__" ? null : value })
            }
          >
            <SelectTrigger id="ledger-account">
              <SelectValue placeholder="Pilih akun…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Pilih akun…</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.code} value={a.code}>
                  {a.code} — {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="ledger-year">Year</Label>
          <Select
            value={currentYear}
            onValueChange={(value) => pushParams({ year: value })}
          >
            <SelectTrigger id="ledger-year" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="ledger-month">Through month</Label>
          <Select
            value={currentMonth}
            onValueChange={(value) =>
              pushParams({ month: value === "all" ? null : value })
            }
          >
            <SelectTrigger id="ledger-month" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Full year</SelectItem>
              {MONTHS.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
