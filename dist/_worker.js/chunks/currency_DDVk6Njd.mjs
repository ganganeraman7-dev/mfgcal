globalThis.process ??= {}; globalThis.process.env ??= {};
const symbols = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "د.إ",
  SAR: "﷼",
  AUD: "A$",
  CAD: "C$",
  JPY: "¥"
};
function currencySymbol(code) {
  return symbols[code];
}
function formatCurrency(value, code) {
  const locale = code === "INR" ? "en-IN" : "en-US";
  return `${symbols[code] || code}${value.toLocaleString(locale)}`;
}
function formatCompactCurrency(value, code) {
  const sym = symbols[code] || code;
  const full = formatCurrency(value, code);
  if (code === "INR") {
    if (value >= 1e7) {
      const cr = value / 1e7;
      return { compact: `${sym}${cr >= 1e3 ? Math.round(cr).toLocaleString("en-IN") : cr.toFixed(1).replace(/\.0$/, "")} Cr`, full };
    }
    if (value >= 1e5) {
      const l = value / 1e5;
      return { compact: `${sym}${l.toFixed(1).replace(/\.0$/, "")} L`, full };
    }
  } else {
    if (value >= 1e9) {
      return { compact: `${sym}${(value / 1e9).toFixed(1).replace(/\.0$/, "")}B`, full };
    }
    if (value >= 1e6) {
      return { compact: `${sym}${(value / 1e6).toFixed(1).replace(/\.0$/, "")}M`, full };
    }
    if (value >= 1e3) {
      return { compact: `${sym}${(value / 1e3).toFixed(1).replace(/\.0$/, "")}K`, full };
    }
  }
  return { compact: full, full };
}

export { formatCurrency as a, currencySymbol as c, formatCompactCurrency as f };
