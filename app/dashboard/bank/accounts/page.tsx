import Link from "next/link";
import { listAccounts, listLeafAccountsForPicker } from "@/lib/services/accounts";
import { listBankAccounts } from "@/lib/services/bank";
import { AddBankAccountDialog } from "@/components/add-bank-account-dialog";
import { EditBankAccountDialog } from "@/components/edit-bank-account-dialog";
import { ToggleBankAccountActiveButton } from "@/components/toggle-bank-account-active-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function BankAccountsPage() {
  const [banks, coaOptions, allAccounts] = await Promise.all([
    listBankAccounts({ includeInactive: true }),
    listLeafAccountsForPicker("BS"),
    listAccounts({ includeInactive: true, pageSize: 500 }),
  ]);

  const coaById = new Map(
    allAccounts.items.map((a) => [a.id, { code: a.code, name: a.name }]),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Bank accounts</h1>
          <p className="text-sm text-stone-500">
            Kas / BCA / BTN and other cash accounts for reconcile & payments
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/bank">Back to bank</Link>
          </Button>
          <AddBankAccountDialog coaOptions={coaOptions} />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>All bank accounts</CardTitle>
          {banks.length > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {banks.length} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent>
          {banks.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Account #</TableHead>
                  <TableHead>COA</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[200px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {banks.map((bank) => {
                  const coa = bank.coaAccountId
                    ? coaById.get(bank.coaAccountId)
                    : undefined;
                  return (
                    <TableRow key={bank.id}>
                      <TableCell className="font-medium">{bank.code}</TableCell>
                      <TableCell>{bank.name}</TableCell>
                      <TableCell className="text-stone-600">
                        {bank.accountNumber || "—"}
                      </TableCell>
                      <TableCell className="text-stone-600">
                        {coa ? `${coa.code} — ${coa.name}` : "—"}
                      </TableCell>
                      <TableCell>
                        {bank.isActive ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="warning">Inactive</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-2">
                          <EditBankAccountDialog
                            bank={bank}
                            coaOptions={coaOptions}
                          />
                          <ToggleBankAccountActiveButton
                            bankId={bank.id}
                            bankCode={bank.code}
                            isActive={bank.isActive}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              title="No bank accounts yet."
              description="Add Kas, BCA, BTN, or another cash account to start importing mutations."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
