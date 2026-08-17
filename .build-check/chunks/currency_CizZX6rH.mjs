globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/currency.ts
var symbols = {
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
	return symbols[code] || code;
}
function formatCurrency(value, code) {
	const locale = code === "INR" ? "en-IN" : "en-US";
	return `${symbols[code] || code}${value.toLocaleString(locale)}`;
}
/** Compact format: < 1L full, 1L–99.99L in L, ≥1Cr in Cr */
function formatCompactCurrency(value, code) {
	const sym = symbols[code] || code;
	const full = formatCurrency(value, code);
	if (code === "INR") {
		if (value >= 1e7) {
			const cr = value / 1e7;
			return {
				compact: `${sym}${cr >= 1e3 ? Math.round(cr).toLocaleString("en-IN") : cr.toFixed(1).replace(/\.0$/, "")} Cr`,
				full
			};
		}
		if (value >= 1e5) return {
			compact: `${sym}${(value / 1e5).toFixed(1).replace(/\.0$/, "")} L`,
			full
		};
	} else {
		if (value >= 1e9) return {
			compact: `${sym}${(value / 1e9).toFixed(1).replace(/\.0$/, "")}B`,
			full
		};
		if (value >= 1e6) return {
			compact: `${sym}${(value / 1e6).toFixed(1).replace(/\.0$/, "")}M`,
			full
		};
		if (value >= 1e3) return {
			compact: `${sym}${(value / 1e3).toFixed(1).replace(/\.0$/, "")}K`,
			full
		};
	}
	return {
		compact: full,
		full
	};
}
//#endregion
export { formatCompactCurrency as n, formatCurrency as r, currencySymbol as t };
