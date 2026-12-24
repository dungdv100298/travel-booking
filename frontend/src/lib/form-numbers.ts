import { z } from "zod";
import { formatMoney } from "./money";

function parse(text: string, min: number, max: number): number | null {
  // Nhận cả "850,000" và "850.000" vì người dùng hay gõ dấu phân cách.
  const digits = text.replace(/[.,\s₫]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  return value >= min && value <= max ? value : null;
}

function rangeMessage(min: number, max: number): string {
  const show = (value: number) => formatMoney(value).slice(0, -1);
  return `Nhập số từ ${show(min)} đến ${show(max)}.`;
}

export const integerField = (min: number, max: number) =>
  z.string().transform((text, context) => {
    const value = parse(text, min, max);
    if (value !== null) return value;
    context.addIssue({ code: "custom", message: rangeMessage(min, max) });
    return z.NEVER;
  });

export const optionalIntegerField = (min: number, max: number) =>
  z.string().transform((text, context) => {
    if (text.trim() === "") return null;
    const value = parse(text, min, max);
    if (value !== null) return value;
    context.addIssue({ code: "custom", message: rangeMessage(min, max) });
    return z.NEVER;
  });
