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

type BankOption = { id: string; name: string };

export function BankFilters({
  banks,
  unreconciledCount,
}: {
  banks: BankOption[];
  unreconciledCount: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentTab = searchParams.get("tab") === "history" ? "history" : "queue";
  const currentAccount = searchParams.get("account") ?? "all";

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
        value={currentTab}
        onValueChange={(value) => pushParams({ tab: value === "queue" ? null : value })}
      >
        <TabsList>
          <TabsTrigger value="queue">
            To reconcile ({unreconciledCount})
          </TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="space-y-2 max-w-xs">
        <Label htmlFor="bank-account-filter">Bank account</Label>
        <Select
          value={currentAccount}
          onValueChange={(value) =>
            pushParams({ account: value === "all" ? null : value })
          }
        >
          <SelectTrigger id="bank-account-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All accounts</SelectItem>
            {banks.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
