import { formatIdr } from "@/lib/money";
import { getDashboardStats } from "@/lib/actions/finance";
import { getUnreconciledCount } from "@/lib/actions/bank";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function DashboardPage() {
  const stats = await getDashboardStats();
  const unreconciled = await getUnreconciledCount();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-stone-500">
          PT Elang Senang Sejahtera — AR and revenue overview
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Invoiced" value={formatIdr(stats.invoiced)} />
        <StatCard title="Paid" value={formatIdr(stats.paid)} />
        <StatCard title="Outstanding AR" value={formatIdr(stats.outstanding)} />
        <StatCard
          title="Unreconciled bank"
          value={String(unreconciled)}
          hint="transactions"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly revenue</CardTitle>
          <CardDescription>Invoice amounts by year-month</CardDescription>
        </CardHeader>
        <CardContent>
          {stats.monthly.length === 0 ? (
            <p className="text-sm text-stone-500">No invoices yet.</p>
          ) : (
            <div className="space-y-2">
              {stats.monthly.map((m) => {
                const max = Math.max(...stats.monthly.map((x) => x.amount), 1);
                const width = Math.max(4, Math.round((m.amount / max) * 100));
                return (
                  <div key={m.label} className="grid grid-cols-[80px_1fr_140px] items-center gap-3 text-sm">
                    <span className="text-stone-500">{m.label}</span>
                    <div className="h-3 rounded bg-stone-100">
                      <div
                        className="h-3 rounded bg-emerald-600"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                    <span className="text-right font-medium">
                      {formatIdr(m.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  title,
  value,
  hint,
}: {
  title: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-xl">{value}</CardTitle>
      </CardHeader>
      {hint ? (
        <CardContent>
          <p className="text-xs text-stone-500">{hint}</p>
        </CardContent>
      ) : null}
    </Card>
  );
}
