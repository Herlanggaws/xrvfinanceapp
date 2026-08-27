import { FilterSkeleton, ListSkeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";

export default function ReportsLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-28 animate-pulse rounded bg-stone-200" />
        <div className="h-4 w-72 animate-pulse rounded bg-stone-200" />
      </div>
      <FilterSkeleton />
      <Card>
        <CardHeader>
          <div className="h-6 w-48 animate-pulse rounded bg-stone-200" />
        </CardHeader>
        <CardContent>
          <ListSkeleton rows={6} />
        </CardContent>
      </Card>
    </div>
  );
}
