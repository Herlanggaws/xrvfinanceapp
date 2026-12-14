const WITHHOLDING_RATE_PERCENT = 2;
const NET_MATCH_TOLERANCE_RUPIAH = 10;

/** Customers usually remit net of 2% PPh; returns that PPh when the bank amount looks like 98% of what is still owed. */
export function suggestTaxWithheld(
  bankAmount: number,
  remainingBalance: number,
): number | null {
  if (bankAmount <= 0 || remainingBalance <= 0) return null;

  const withholding = Math.round(
    (remainingBalance * WITHHOLDING_RATE_PERCENT) / 100,
  );
  const expectedNetAmount = remainingBalance - withholding;
  const isNetOfWithholding =
    Math.abs(bankAmount - expectedNetAmount) <= NET_MATCH_TOLERANCE_RUPIAH;
  if (!isNetOfWithholding) return null;

  // Tolerance can push bank + PPh past the balance, which recordPayment rejects.
  const suggestion = Math.min(withholding, remainingBalance - bankAmount);
  return suggestion > 0 ? suggestion : null;
}
