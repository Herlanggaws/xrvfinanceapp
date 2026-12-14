const CENTS_PER_RUPIAH = 100;

const SIGNED_AMOUNT_PATTERN = /^([+-])?\s*(?:rp\.?\s*)?(\S+)$/i;
const PLAIN_DECIMAL_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;
const ID_DECIMAL_PATTERN = /^(\d{1,3}(?:\.\d{3})*|\d+),(\d{1,2})$/;
const ID_THOUSANDS_PATTERN = /^\d{1,3}(?:\.\d{3})+$/;

function invalidAmount(): never {
  // The offending text is left out on purpose: a mis-mapped column can hold a description.
  throw new Error("Invalid IDR amount");
}

function centsFromParts(integerPart: string, fractionPart = ""): number {
  const cents = Number(integerPart) * CENTS_PER_RUPIAH + Number(fractionPart.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) invalidAmount();
  return cents;
}

function unsignedAmountToCents(text: string): number {
  const idDecimal = ID_DECIMAL_PATTERN.exec(text);
  if (idDecimal) return centsFromParts(idDecimal[1].replace(/\./g, ""), idDecimal[2]);

  if (ID_THOUSANDS_PATTERN.test(text)) return centsFromParts(text.replace(/\./g, ""));

  const plain = PLAIN_DECIMAL_PATTERN.exec(text);
  if (plain) return centsFromParts(plain[1], plain[2]);

  return invalidAmount();
}

/**
 * Accepts the two formats seen in bank exports: "2008003.00" (BCA) and
 * "Rp 1.100.000,00" (BTN). Anything else throws instead of becoming 0.
 */
export function parseIdrAmountToCents(raw: string): number {
  const cleaned = raw.replace(/\u00a0/g, " ").trim().replace(/^'+/, "");
  const match = SIGNED_AMOUNT_PATTERN.exec(cleaned);
  if (!match) return invalidAmount();

  const sign = match[1] === "-" ? -1 : 1;
  return sign * unsignedAmountToCents(match[2]);
}

export function centsToRupiah(cents: number): number {
  const rupiah = Math.round(Math.abs(cents) / CENTS_PER_RUPIAH);
  return cents < 0 ? -rupiah : rupiah;
}

/** Whole rupiah, rounded the same way as the ledger stores amounts. */
export function parseIdrAmount(raw: string): number {
  return centsToRupiah(parseIdrAmountToCents(raw));
}

/** Spreadsheet cells arrive either as formatted text or as raw numbers. */
export function cellToCents(cell: unknown): number {
  if (typeof cell === "number") {
    if (!Number.isFinite(cell)) invalidAmount();
    return Math.round(cell * CENTS_PER_RUPIAH);
  }
  if (typeof cell === "string") return parseIdrAmountToCents(cell);
  return invalidAmount();
}
