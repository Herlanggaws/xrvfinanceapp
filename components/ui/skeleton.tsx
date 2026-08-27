export function FilterSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-4 w-16 animate-pulse rounded bg-stone-200" />
          <div className="h-10 animate-pulse rounded-md bg-stone-200" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 animate-pulse rounded-md border border-stone-200 bg-stone-100"
        />
      ))}
    </div>
  );
}
