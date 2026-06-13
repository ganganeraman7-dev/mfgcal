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

export { currencySymbol as c, formatCurrency as f };
