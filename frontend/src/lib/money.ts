const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 1,500,000₫ (NFR-L02). */
export function formatMoney(amount: number): string {
  return `${formatter.format(amount)}₫`;
}

/** Dạng gọn cho ô lịch hẹp: 850k, 1.2M. */
export function formatMoneyShort(amount: number): string {
  if (amount >= 1_000_000) return `${Number((amount / 1_000_000).toFixed(2))}M`;
  if (amount >= 1_000) return `${Number((amount / 1_000).toFixed(0))}k`;
  return String(amount);
}
