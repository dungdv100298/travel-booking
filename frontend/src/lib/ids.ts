/** ID trên URL là số nguyên dương; giá trị khác coi như không tìm thấy. */
export function parseId(value: string | undefined): number | null {
  return value && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null;
}
