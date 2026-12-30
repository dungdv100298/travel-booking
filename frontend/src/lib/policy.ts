/** Đọc văn bản chính sách trong content/policies. Dùng chung cho trang web và script tạo PDF. */

export type PolicyId = "chinh-sach-khach-hang" | "chinh-sach-nha-cung-cap";

export const policyIds: PolicyId[] = ["chinh-sach-khach-hang", "chinh-sach-nha-cung-cap"];

export type Clause = { code: string; title: string; anchor: string };

export type Policy = {
  title: string;
  version: string;
  /** Dạng 2027-01-01. */
  effectiveDate: string;
  /** Markdown, đã bỏ phần khai báo ở đầu file. */
  body: string;
  /** Các mục lớn, dùng làm mục lục. */
  sections: Clause[];
};

export const policyPdfPath = (id: PolicyId) => `/policies/${id}.pdf`;

/** "KH-5.2 Cách đếm số ngày" thành mã KH-5.2 và neo kh-5-2. Neo theo mã nên sửa tiêu đề không làm hỏng link. */
export function parseClause(heading: string): Clause {
  const match = /^((?:KH|NCC)-\d+(?:\.\d+)?) (.+)$/.exec(heading.trim());
  if (!match) throw new Error(`Tiêu đề chính sách thiếu mã điều khoản: "${heading}"`);
  const [, code, title] = match as unknown as [string, string, string];
  return { code, title, anchor: code.toLowerCase().replace(".", "-") };
}

export function parsePolicy(source: string): Policy {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source);
  if (!match) throw new Error("File chính sách thiếu phần khai báo ở đầu");
  const [, header, body] = match as unknown as [string, string, string];
  const meta = new Map(
    header.split("\n").map((line) => {
      const colon = line.indexOf(":");
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()] as const;
    }),
  );
  const field = (name: string) => {
    const value = meta.get(name);
    if (!value) throw new Error(`File chính sách thiếu "${name}"`);
    return value;
  };
  return {
    title: field("title"),
    version: field("version"),
    effectiveDate: field("effective_date"),
    body: body.trim(),
    sections: [...body.matchAll(/^## (.+)$/gm)].map(([, heading]) => parseClause(heading!)),
  };
}
