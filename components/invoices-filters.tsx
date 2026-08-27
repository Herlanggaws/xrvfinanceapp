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

export function InvoicesFilters({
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

  const currentQ = searchParams.get("q") ?? "";
  const yearFromUrl = searchParams.get("year");
  const currentYear =
    yearFromUrl === "all" ? "all" : (yearFromUrl ?? String(defaultYear));
  const currentStatus = searchParams.get("status") ?? "all";
  const currentVoided = searchParams.get("voided") ?? "exclude";
  const currentAging = searchParams.get("aging") ?? "all";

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
      className={`grid gap-3 md:grid-cols-5 ${isPending ? "opacity-70" : ""}`}
    >
      <div className="space-y-2 md:col-span-1">
        <Label htmlFor="invoice-search">Search</Label>
        <Input
          id="invoice-search"
          placeholder="Number or customer…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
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
