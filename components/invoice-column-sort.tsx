"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { InvoiceListSort, SortDir } from "@/lib/services/invoices";

export function InvoiceColumnSort({
  column,
  label,
}: {
  column: InvoiceListSort;
  label: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const currentSort = searchParams.get("sort");
  const currentDir = searchParams.get("dir");
  const isActive = currentSort === column;
  const indicator =
    isActive && currentDir === "asc"
      ? " ↑"
      : isActive && currentDir === "desc"
        ? " ↓"
        : "";

  function applySort(dir: SortDir) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("sort", column);
    params.set("dir", dir);
    params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname);
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="-ml-1 inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-medium hover:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
        >
          {label}
          <span className="text-stone-400" aria-hidden>
            {indicator || " ▾"}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => applySort("asc")}>
          Ascending
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => applySort("desc")}>
          Descending
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
