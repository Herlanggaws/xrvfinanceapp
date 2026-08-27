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

export function AccountsFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentQ = searchParams.get("q") ?? "";
  const currentType = searchParams.get("type") ?? "all";
  const currentInactive = searchParams.get("inactive") === "1";
  const [q, setQ] = useState(currentQ);

  useEffect(() => {
    setQ(currentQ);
  }, [currentQ]);

  function pushParams(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname);
    });
  }

  useEffect(() => {
    if (q === currentQ) return;
    const handle = window.setTimeout(() => {
      pushParams((params) => {
        const trimmed = q.trim();
        if (trimmed) params.set("q", trimmed);
        else params.delete("q");
      });
    }, 300);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div
      className={`grid gap-4 sm:grid-cols-3 ${isPending ? "opacity-70" : ""}`}
    >
      <div className="space-y-2">
        <Label htmlFor="account-search">Search</Label>
        <Input
          id="account-search"
          placeholder="Code or name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label>Statement</Label>
        <Select
          value={currentType}
          onValueChange={(value) => {
            pushParams((params) => {
              if (value === "all") params.delete("type");
              else params.set("type", value);
            });
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="BS">Balance sheet (BS)</SelectItem>
            <SelectItem value="LR">P&amp;L (LR)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Status</Label>
        <Select
          value={currentInactive ? "all" : "active"}
          onValueChange={(value) => {
            pushParams((params) => {
              if (value === "all") params.set("inactive", "1");
              else params.delete("inactive");
            });
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active only</SelectItem>
            <SelectItem value="all">Include inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
