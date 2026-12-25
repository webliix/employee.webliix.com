const CURRENCY_LOCALES: Record<string, string> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
  AED: "en-AE",
  AUD: "en-AU",
  CAD: "en-CA",
  SGD: "en-SG",
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "AED ",
  AUD: "A$",
  CAD: "CA$",
  SGD: "S$",
};

export function getPortalCurrencySymbol(currency?: string | null): string {
  const code = (currency || "INR").toUpperCase().trim();
  return CURRENCY_SYMBOLS[code] || `${code} `;
}

export function formatPortalCurrency(
  amount: number | string | null | undefined,
  currency?: string | null
): string {
  const code = (currency || "INR").toUpperCase().trim();
  const locale = CURRENCY_LOCALES[code] || "en-US";
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(safeNum);
  } catch {
    return `${CURRENCY_SYMBOLS[code] || `${code} `}${safeNum.toFixed(2)}`;
  }
}
