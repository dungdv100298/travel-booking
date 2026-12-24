/** Nhận "0912 345 678" hoặc "+84 912 345 678"; trả về dạng +84… hoặc null nếu sai. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s.\-()]/g, "");
  const match = /^(?:\+84|0)([235789]\d{8})$/.exec(digits);
  return match ? `+84${match[1]}` : null;
}

export function formatPhone(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) return phone;
  const local = `0${normalized.slice(3)}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

/** Contract nhận số Việt Nam hoặc số quốc tế dạng +xxxxxxxx. */
export function isPhone(input: string): boolean {
  return normalizePhone(input) !== null || /^\+\d{8,15}$/.test(input.replace(/[\s.\-()]/g, ""));
}
