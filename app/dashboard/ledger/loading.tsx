import { FilterSkeleton } from "@/components/ui/skeleton";

export default function LedgerLoading() {
  return (
    <div className="space-y-6">
      <div>
        <div className="h-8 w-40 animate-pulse rounded bg-stone-200" />
        <div className="mt-2 h-4 w-72 animate-pulse rounded bg-stone-100" />
      </div>
      <FilterSkeleton />
      <div className="h-64 animate-pulse rounded-lg border border-stone-200 bg-stone-50" />
    </div>
  );
}
