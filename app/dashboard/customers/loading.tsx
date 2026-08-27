import { FilterSkeleton, ListSkeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";

export default function CustomersLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-32 animate-pulse rounded bg-stone-200" />
          <div className="h-4 w-48 animate-pulse rounded bg-stone-200" />
        </div>
        <div className="h-10 w-32 animate-pulse rounded-md bg-stone-200" />
      </div>
      <FilterSkeleton />
      <Card>
        <CardHeader>
          <div className="h-6 w-40 animate-pulse rounded bg-stone-200" />
        </CardHeader>
        <CardContent>
          <ListSkeleton rows={6} />
        </CardContent>
      </Card>
    </div>
  );
}
