import {
  getProfitAndLoss,
  getProjectPnl,
  getTrialBalance,
} from "@/lib/actions/journals";
import { formatIdr } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const params = await searchParams;
  const year = Number(params.year ?? new Date().getFullYear());

  const [tb, pnl, projectPnl] = await Promise.all([
    getTrialBalance(year),
    getProfitAndLoss(year),
    getProjectPnl(year),
  ]);

  const debitTotal = tb.reduce((s, r) => s + r.debit, 0);
  const creditTotal = tb.reduce((s, r) => s + r.credit, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Reports</h1>
          <p className="text-sm text-stone-500">
            Trial balance, P&L, and project profitability
          </p>
        </div>
        <form className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="year">Year</Label>
            <Input
              id="year"
              name="year"
              type="number"
              defaultValue={year}
              className="h-9 w-24"
            />
          </div>
          <Button type="submit" size="sm" className="h-9">
            Apply
          </Button>
        </form>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profit & Loss {year}</CardTitle>
            <CardDescription>Includes PPh Final 0.5%</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Revenue" value={formatIdr(pnl.revenue)} />
            <Row label="COGS" value={formatIdr(pnl.cogs)} />
            <Row label="Gross profit" value={formatIdr(pnl.grossProfit)} />
            <Row label="Expenses" value={formatIdr(pnl.expenses)} />
            <Row
              label="Operating profit"
              value={formatIdr(pnl.operatingProfit)}
            />
            <Row label="PPh Final 0.5%" value={formatIdr(pnl.pphFinal)} />
            <Row
              label="Earning after tax"
              value={formatIdr(pnl.earningAfterTax)}
              strong
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Balance sheet snapshot</CardTitle>
            <CardDescription>
              Net from journal balances (assets positive = debit)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {tb
              .filter((r) => r.statementType === "BS" && r.balance !== 0)
              .slice(0, 20)
              .map((r) => (
                <Row
                  key={r.code}
                  label={`${r.code} ${r.name}`}
                  value={formatIdr(r.balance)}
                />
              ))}
            {tb.filter((r) => r.statementType === "BS" && r.balance !== 0)
              .length === 0 ? (
              <p className="text-stone-500">No BS balances yet.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>P&L by project</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-stone-200 text-stone-500">
              <tr>
                <th className="py-2 font-medium">Project</th>
                <th className="py-2 font-medium">Revenue</th>
                <th className="py-2 font-medium">Cost</th>
                <th className="py-2 font-medium">Profit</th>
              </tr>
            </thead>
            <tbody>
              {projectPnl.map((p) => (
                <tr key={p.project} className="border-b border-stone-100">
                  <td className="py-2">{p.project}</td>
                  <td className="py-2">{formatIdr(p.revenue)}</td>
                  <td className="py-2">{formatIdr(p.cost)}</td>
                  <td className="py-2 font-medium">{formatIdr(p.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {projectPnl.length === 0 ? (
            <p className="text-sm text-stone-500">No project activity yet.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Trial balance {year}</CardTitle>
          <CardDescription>
            Debit {formatIdr(debitTotal)} · Credit {formatIdr(creditTotal)}
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-stone-200 text-stone-500">
              <tr>
                <th className="py-2 font-medium">COA</th>
                <th className="py-2 font-medium">Name</th>
                <th className="py-2 font-medium">Debit</th>
                <th className="py-2 font-medium">Credit</th>
                <th className="py-2 font-medium">Balance</th>
              </tr>
            </thead>
            <tbody>
              {tb.map((r) => (
                <tr key={r.code} className="border-b border-stone-100">
                  <td className="py-2">{r.code}</td>
                  <td className="py-2">{r.name}</td>
                  <td className="py-2">{r.debit ? formatIdr(r.debit) : ""}</td>
                  <td className="py-2">{r.credit ? formatIdr(r.credit) : ""}</td>
                  <td className="py-2">{formatIdr(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-stone-600">{label}</span>
      <span className={strong ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}
