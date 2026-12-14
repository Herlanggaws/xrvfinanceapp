import Link from "next/link";
import { getSettings } from "@/lib/services/settings";
import { SettingsForm } from "@/components/settings-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function SettingsPage() {
  const settings = await getSettings();
  const pphPercent = (settings.pphRateBps / 100).toFixed(2);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-stone-500">
          Company defaults and links to master data
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Company &amp; defaults</CardTitle>
          <CardDescription>
            Company label, default report year, PPh Final rate, and period lock
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SettingsForm
            companyName={settings.companyName}
            defaultYear={settings.defaultYear}
            pphPercent={pphPercent}
            lockedThrough={settings.lockedThrough}
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Chart of accounts</CardTitle>
            <CardDescription>
              Create, edit, or deactivate COA accounts used by journals
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/accounts">Manage accounts</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bank accounts</CardTitle>
            <CardDescription>
              Kas / BCA / BTN and other cash accounts for import &amp; payments
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/bank/accounts">Manage bank accounts</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>User management</CardTitle>
            <CardDescription>
              Tambah akun login untuk tim finance (email + password)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/settings/users">Manage users</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
