"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClassName =
  "flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm";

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
      className={`grid gap-3 md:grid-cols-4 ${isPending ? "opacity-70" : ""}`}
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
        <select
          id="invoice-status"
          className={selectClassName}
          value={currentStatus}
          onChange={(e) =>
            pushParams({
              status: e.target.value === "all" ? null : e.target.value,
            })
          }
        >
          <option value="all">All</option>
          <option value="BL">BL (unpaid)</option>
          <option value="L">L (paid)</option>
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="invoice-year">Year</Label>
        <select
          id="invoice-year"
          className={selectClassName}
          value={currentYear}
          onChange={(e) => {
            const value = e.target.value;
            pushParams({ year: value === "all" ? "all" : value || null });
          }}
        >
          <option value="all">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="invoice-voided">Voided</Label>
        <select
          id="invoice-voided"
          className={selectClassName}
          value={currentVoided}
          onChange={(e) =>
            pushParams({
              voided: e.target.value === "exclude" ? null : e.target.value,
            })
          }
        >
          <option value="exclude">Hide voided</option>
          <option value="include">Include voided</option>
        </select>
      </div>
    </div>
  );
}

export function InvoicesPagination({
  page,
  pageSize,
  total,
}: {
  page: number;
  pageSize: number;
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const canPrev = page > 1;
  const canNext = page < totalPages;

  function goTo(nextPage: number) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextPage <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(nextPage));
    }
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  }

  if (total === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-stone-600">
      <span>
        Showing {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canPrev}
          onClick={() => goTo(page - 1)}
        >
          Prev
        </Button>
        <span>
          Page {page} of {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canNext}
          onClick={() => goTo(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
