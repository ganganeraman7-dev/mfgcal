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
