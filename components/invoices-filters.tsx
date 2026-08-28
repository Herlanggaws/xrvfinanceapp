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

export function InvoicesFilters({
  years,
  defaultYear,
  customers,
  projects,
}: {
  years: number[];
  defaultYear: number;
  customers: { id: string; name: string }[];
  projects: string[];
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
  const currentStatus = searchParams.get("status") ?? "all";
  const currentVoided = searchParams.get("voided") ?? "exclude";
  const currentAging = searchParams.get("aging") ?? "all";
  const currentCustomer = searchParams.get("customer") ?? "";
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

  return (
    <div
      className={`grid gap-3 md:grid-cols-3 lg:grid-cols-4 ${isPending ? "opacity-70" : ""}`}
    >
      <div className="space-y-2">
        <Label htmlFor="invoice-search">Search</Label>
        <Input
          id="invoice-search"
          placeholder="Number or customer…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="invoice-customer">Customer</Label>
        <Select
          value={currentCustomer || "__all__"}
          onValueChange={(value) =>
            pushParams({ customer: value === "__all__" ? null : value })
          }
        >
          <SelectTrigger id="invoice-customer">
            <SelectValue placeholder="All customers" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All customers</SelectItem>
            {customers.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="invoice-status">Status</Label>
        <Select
          value={currentStatus}
          onValueChange={(value) =>
            pushParams({ status: value === "all" ? null : value })
          }
        >
          <SelectTrigger id="invoice-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="BL">BL (unpaid)</SelectItem>
            <SelectItem value="L">L (paid)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="invoice-aging">Aging</Label>
        <Select
          value={currentAging}
          onValueChange={(value) =>
            pushParams({ aging: value === "all" ? null : value })
          }
        >
          <SelectTrigger id="invoice-aging">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All ages</SelectItem>
            <SelectItem value="0-30">0–30 days</SelectItem>
            <SelectItem value="31-60">31–60 days</SelectItem>
            <SelectItem value="61-90">61–90 days</SelectItem>
            <SelectItem value="90+">90+ days</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="invoice-year">Year</Label>
        <Select
          value={currentYear}
          onValueChange={(value) =>
            pushParams({ year: value === "all" ? "all" : value })
          }
        >
          <SelectTrigger id="invoice-year">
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
        <Label htmlFor="invoice-month">Month</Label>
        <Select
          value={currentMonth || "__all__"}
          onValueChange={(value) =>
            pushParams({ month: value === "__all__" ? null : value })
          }
        >
          <SelectTrigger id="invoice-month">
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
        <Label htmlFor="invoice-project">Project</Label>
        <Select
          value={currentProject || "__all__"}
          onValueChange={(value) =>
            pushParams({ project: value === "__all__" ? null : value })
          }
        >
          <SelectTrigger id="invoice-project">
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
      <div className="space-y-2">
        <Label htmlFor="invoice-voided">Voided</Label>
        <Select
          value={currentVoided}
          onValueChange={(value) =>
            pushParams({ voided: value === "exclude" ? null : value })
          }
        >
          <SelectTrigger id="invoice-voided">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="exclude">Hide voided</SelectItem>
            <SelectItem value="include">Include voided</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
