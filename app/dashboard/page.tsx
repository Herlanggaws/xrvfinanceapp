import Link from "next/link";
import { formatIdr } from "@/lib/money";
import { getArAging, getDashboardStats } from "@/lib/actions/finance";
import { getUnreconciledCount } from "@/lib/actions/bank";
import { getSettings } from "@/lib/services/settings";
import { InfoTooltip } from "@/components/info-tooltip";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function DashboardPage() {
  const [stats, unreconciled, aging, settings] = await Promise.all([
    getDashboardStats(),
    getUnreconciledCount(),
    getArAging(),
    getSettings(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-stone-500">
          {settings.companyName} — AR and revenue overview
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Invoiced"
          value={formatIdr(stats.invoiced)}
          href="/dashboard/invoices?year=all"
          tooltip="Total nominal semua invoice yang belum di-void. Klik untuk membuka daftar invoice."
        />
        <StatCard
          title="Paid"
          value={formatIdr(stats.paid)}
          href="/dashboard/invoices?status=L&year=all"
          tooltip="Jumlah yang sudah dibayar customer (status L). Klik untuk melihat invoice lunas."
        />
        <StatCard
          title="Outstanding AR"
          value={formatIdr(stats.outstanding)}
          href="/dashboard/invoices?status=BL&year=all"
          tooltip="Sisa piutang: invoiced dikurangi paid. Klik untuk daftar invoice belum lunas (BL)."
        />
        <StatCard
          title="Unreconciled bank"
          value={String(unreconciled)}
          hint="transactions"
          href="/dashboard/bank?tab=queue"
          tooltip="Jumlah mutasi bank yang belum dicocokkan ke invoice/pembayaran. Klik untuk antrean reconcile."
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-1.5">
            <CardTitle>AR aging</CardTitle>
            <InfoTooltip content="Memecah outstanding AR menurut umur piutang (0–30, 31–60, 61–90, 90+ hari) dihitung dari tanggal completed, atau akhir bulan invoice jika completed kosong. Klik bucket untuk filter daftar invoice." />
          </div>
          <CardDescription>
            Outstanding by days since completed date (or period end)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {aging.map((bucket) => (
              <Link
                key={bucket.bucket}
                href={`/dashboard/invoices?status=BL&aging=${bucket.bucket}&year=all`}
                className="rounded-md border border-stone-200 p-3 transition-colors hover:border-emerald-600/40 hover:bg-stone-50"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                  {bucket.bucket === "90+"
                    ? "90+ days"
                    : `${bucket.bucket} days`}
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {formatIdr(bucket.amount)}
                </p>
                <p className="text-xs text-stone-500">
                  {bucket.count} invoice{bucket.count === 1 ? "" : "s"}
                </p>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-1.5">
            <CardTitle>Monthly revenue</CardTitle>
            <InfoTooltip content="Total nominal invoice (non-void) dikelompokkan per tahun-bulan. Ini berbasis invoice, bukan jurnal pendapatan." />
          </div>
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
                  <div
                    key={m.label}
                    className="grid grid-cols-[80px_1fr_140px] items-center gap-3 text-sm"
                  >
                    <span className="text-stone-500">{m.label}</span>
                    <div className="h-3 rounded bg-stone-100">
                      <div
                        className="h-3 rounded bg-emerald-600"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                    <span className="text-right font-medium tabular-nums">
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
  href,
  tooltip,
}: {
  title: string;
  value: string;
  hint?: string;
  href: string;
  tooltip: string;
}) {
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-1">
          <CardDescription>{title}</CardDescription>
          <InfoTooltip content={tooltip} label={`About ${title}`} />
        </div>
        <Link href={href} className="block transition-opacity hover:opacity-90">
          <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
        </Link>
      </CardHeader>
      {hint ? (
        <CardContent>
          <p className="text-xs text-stone-500">{hint}</p>
        </CardContent>
      ) : null}
    </Card>
  );
}
