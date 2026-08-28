"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

export function JournalsFilters({
  years,
  projects,
  defaultYear,
}: {
  years: number[];
  projects: string[];
  defaultYear: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentQ = searchParams.get("q") ?? "";
  const yearFromUrl = searchParams.get("year");
  const currentYear =
    yearFromUrl === "all" ? "all" : (yearFromUrl ?? String(defaultYear));
  const currentMonth = searchParams.get("month") ?? "";
  const currentFrom = searchParams.get("from") ?? "";
  const currentTo = searchParams.get("to") ?? "";
  const currentProject = searchParams.get("project") ?? "";

  const [q, setQ] = useState(currentQ);

  useEffect(() => {
    setQ(currentQ);
  }, [currentQ]);

  function pushParams(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value == null || value === "") {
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

  useEffect(() => {
    if (q === currentQ) return;
    const handle = window.setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      const trimmed = q.trim();
      if (trimmed) params.set("q", trimmed);
      else params.delete("q");
      params.delete("page");
      const query = params.toString();
      startTransition(() => {
        router.push(query ? `${pathname}?${query}` : pathname);
      });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [q, currentQ, searchParams, pathname, router]);

  function pushDateRange(updates: { from?: string | null; to?: string | null }) {
    let from = updates.from !== undefined ? updates.from : currentFrom || null;
    let to = updates.to !== undefined ? updates.to : currentTo || null;

    if (from && to && from > to) {
      [from, to] = [to, from];
    }

    pushParams({
      from: from || null,
      to: to || null,
    });
  }

  return (
    <div
      className={`grid gap-3 md:grid-cols-3 lg:grid-cols-6 ${isPending ? "opacity-70" : ""}`}
    >
      <div className="space-y-2 md:col-span-1 lg:col-span-1">
        <Label htmlFor="journal-search">Search</Label>
        <Input
          id="journal-search"
          placeholder="Ref, memo, project…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="journal-year">Year</Label>
        <Select
          value={currentYear}
          onValueChange={(value) =>
            pushParams({ year: value === "all" ? "all" : value })
          }
        >
          <SelectTrigger id="journal-year">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All years</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="journal-month">Month</Label>
        <Select
          value={currentMonth || "__all__"}
          onValueChange={(value) =>
            pushParams({ month: value === "__all__" ? null : value })
          }
        >
          <SelectTrigger id="journal-month">
            <SelectValue placeholder="All months" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All months</SelectItem>
            {MONTHS.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="journal-from">From</Label>
        <Input
          id="journal-from"
          type="date"
          value={currentFrom}
          onChange={(e) => pushDateRange({ from: e.target.value || null })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="journal-to">To</Label>
        <Input
          id="journal-to"
          type="date"
          value={currentTo}
          onChange={(e) => pushDateRange({ to: e.target.value || null })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="journal-project">Project</Label>
        <Select
          value={currentProject || "__all__"}
          onValueChange={(value) =>
            pushParams({ project: value === "__all__" ? null : value })
          }
        >
          <SelectTrigger id="journal-project">
            <SelectValue placeholder="All projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All projects</SelectItem>
            <SelectItem value="Unassigned">Unassigned</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
