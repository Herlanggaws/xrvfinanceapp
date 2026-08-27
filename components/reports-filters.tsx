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

const TABS = [
  { value: "pnl", label: "P&L" },
  { value: "bs", label: "Balance sheet" },
  { value: "tb", label: "Trial balance" },
  { value: "project", label: "Project P&L" },
] as const;

export type ReportsTab = (typeof TABS)[number]["value"];

export function ReportsFilters({
  years,
  defaultYear,
}: {
  years: number[];
  defaultYear: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const yearFromUrl = searchParams.get("year");
  const currentYear = yearFromUrl ?? String(defaultYear);
  const currentMonth = searchParams.get("month") ?? "all";
  const tabParam = searchParams.get("tab");
  const currentTab: ReportsTab =
    tabParam === "bs" || tabParam === "tb" || tabParam === "project"
      ? tabParam
      : "pnl";

  function pushParams(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value == null || value === "" || value === "all") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname);
    });
  }

  return (
    <div className={`space-y-4 ${isPending ? "opacity-70" : ""}`}>
      <Tabs
        value={currentTab}
        onValueChange={(value) =>
          pushParams({ tab: value === "pnl" ? null : value })
        }
      >
        <TabsList>
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <Label htmlFor="reports-year">Year</Label>
          <Select
            value={currentYear}
            onValueChange={(value) => pushParams({ year: value })}
          >
            <SelectTrigger id="reports-year" className="w-28">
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
          <Label htmlFor="reports-month">Through month</Label>
          <Select
            value={currentMonth}
            onValueChange={(value) =>
              pushParams({ month: value === "all" ? null : value })
            }
          >
            <SelectTrigger id="reports-month" className="w-36">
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
