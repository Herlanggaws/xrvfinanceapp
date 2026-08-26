/** Amounts are stored as integer rupiah (no floats). */

export function toRupiah(amount: number | string | null | undefined): number {
  if (amount == null || amount === "") return 0;
  const n = typeof amount === "number" ? amount : Number(String(amount).replace(/,/g, ""));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}

export function formatIdr(amount: number | null | undefined): string {
  const value = amount ?? 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}
