"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const nav = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/customers", label: "Customers" },
  { href: "/dashboard/invoices", label: "Invoices" },
  { href: "/dashboard/bank", label: "Bank" },
  { href: "/dashboard/journals", label: "Journals" },
  { href: "/dashboard/ledger", label: "Ledger" },
  { href: "/dashboard/projects", label: "Projects" },
  { href: "/dashboard/reports", label: "Reports" },
  { href: "/dashboard/export", label: "Export" },
  { href: "/dashboard/settings", label: "Settings" },
  { href: "/dashboard/help", label: "Panduan" },
];

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function linkClassName(pathname: string, href: string, mobile: boolean) {
  const active = isActive(pathname, href);
  const base = mobile ? "whitespace-nowrap" : "";
  if (active) {
    return `${base} font-medium text-stone-900`.trim();
  }
  return `${base} text-stone-600 hover:text-stone-900`.trim();
}

export function DashboardNavDesktop() {
  const pathname = usePathname();

  return (
    <nav className="hidden gap-4 text-sm md:flex">
      {nav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={linkClassName(pathname, item.href, false)}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function DashboardNavMobile() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-3 overflow-x-auto border-t border-stone-100 px-4 py-2 text-sm md:hidden">
      {nav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={linkClassName(pathname, item.href, true)}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
