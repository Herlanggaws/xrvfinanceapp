import Link from "next/link";
import { requireUser, logoutAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import {
  DashboardNavDesktop,
  DashboardNavMobile,
} from "@/components/dashboard-nav";
import { countPendingReview } from "@/lib/services/review";
import { Toaster } from "sonner";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const pendingReviewCount = await countPendingReview();

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="font-semibold tracking-tight">
              XERV Finance
            </Link>
            <DashboardNavDesktop pendingReviewCount={pendingReviewCount} />
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-stone-500 sm:inline">
              {user.email}
            </span>
            <form action={logoutAction}>
              <Button type="submit" variant="outline" size="sm">
                Log out
              </Button>
            </form>
          </div>
        </div>
        <DashboardNavMobile pendingReviewCount={pendingReviewCount} />
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
      <Toaster richColors position="top-right" />
    </div>
  );
}
