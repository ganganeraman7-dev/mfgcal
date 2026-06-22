const symbols: Record<string, string> = {
  INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'د.إ', SAR: '﷼', AUD: 'A$', CAD: 'C$', JPY: '¥',
};

export function currencySymbol(code: string): string {
  return symbols[code] || code;
}

export function formatCurrency(value: number, code: string): string {
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  return `${symbols[code] || code}${value.toLocaleString(locale)}`;
}

/** Compact format: < 1L full, 1L–99.99L in L, ≥1Cr in Cr */
export function formatCompactCurrency(value: number, code: string): { compact: string; full: string } {
  const sym = symbols[code] || code;
  const full = formatCurrency(value, code);
  if (code === 'INR') {
    if (value >= 1_00_00_000) {
      const cr = value / 1_00_00_000;
      return { compact: `${sym}${cr >= 1000 ? Math.round(cr).toLocaleString('en-IN') : cr.toFixed(1).replace(/\.0$/, '')} Cr`, full };
    }
    if (value >= 1_00_000) {
      const l = value / 1_00_000;
      return { compact: `${sym}${l.toFixed(1).replace(/\.0$/, '')} L`, full };
    }
  } else {
    if (value >= 1_000_000_000) {
      return { compact: `${sym}${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`, full };
    }
    if (value >= 1_000_000) {
      return { compact: `${sym}${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`, full };
    }
    if (value >= 1_000) {
      return { compact: `${sym}${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`, full };
    }
  }
  return { compact: full, full };
}
