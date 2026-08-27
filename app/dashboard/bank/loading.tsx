import { ListSkeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";

export default function BankLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-20 animate-pulse rounded bg-stone-200" />
          <div className="h-4 w-56 animate-pulse rounded bg-stone-200" />
        </div>
        <div className="flex gap-3">
          <div className="h-6 w-24 animate-pulse rounded-full bg-stone-200" />
          <div className="h-10 w-20 animate-pulse rounded-md bg-stone-200" />
        </div>
      </div>
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-md bg-stone-200" />
        <div className="h-10 w-48 animate-pulse rounded-md bg-stone-200" />
      </div>
      <Card>
        <CardHeader>
          <div className="h-6 w-36 animate-pulse rounded bg-stone-200" />
        </CardHeader>
        <CardContent>
          <ListSkeleton rows={5} />
        </CardContent>
      </Card>
    </div>
  );
}
