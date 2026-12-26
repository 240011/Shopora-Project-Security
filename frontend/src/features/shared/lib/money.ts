export function money(n?: number | null): string {
  if (typeof n !== 'number') return '\u2014';
  return new Intl.NumberFormat('en-NP', { style: 'currency', currency: 'NPR', maximumFractionDigits: 2 }).format(n);
}

export function deliveryFee(subtotal?: number): number {
  return (subtotal ?? 0) >= 3000 ? 0 : 150;
}

export const nextOrderStatuses: Record<string, string[]> = {
  placed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};