import { FilterSkeleton, ListSkeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";

export default function InvoicesLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-28 animate-pulse rounded bg-stone-200" />
          <div className="h-4 w-52 animate-pulse rounded bg-stone-200" />
        </div>
        <div className="h-10 w-32 animate-pulse rounded-md bg-stone-200" />
      </div>
      <FilterSkeleton />
      <Card>
        <CardHeader>
          <div className="h-6 w-32 animate-pulse rounded bg-stone-200" />
        </CardHeader>
        <CardContent>
          <ListSkeleton rows={8} />
        </CardContent>
      </Card>
    </div>
  );
}
