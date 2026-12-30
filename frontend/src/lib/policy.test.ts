import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseClause, parsePolicy, policyIds, policyPdfPath } from "./policy";

describe.each(policyIds)("%s", (id) => {
  const policy = parsePolicy(readFileSync(`content/policies/${id}.md`, "utf8"));
  const clauses = [...policy.body.matchAll(/^#{2,3} (.+)$/gm)].map(([, heading]) => parseClause(heading!));

  it("đánh mã liên tục, không trùng", () => {
    const expected: string[] = [];
    let section = 0;
    let item = 0;
    for (const { code } of clauses) {
      const prefix = code.split("-")[0];
      if (code.includes(".")) item += 1;
      else [section, item] = [section + 1, 0];
      expected.push(`${prefix}-${section}${item ? `.${item}` : ""}`);
    }
    expect(clauses.map(({ code }) => code)).toEqual(expected);
  });

  it("mọi link nội bộ trỏ tới điều khoản có thật và ghi đúng mã", () => {
    const anchors = new Map(clauses.map(({ anchor, code }) => [anchor, code]));
    const links = [...policy.body.matchAll(/\[([^\]]+)\]\(#([^)]+)\)/g)];
    expect(links.length).toBeGreaterThan(0);
    for (const [, label, anchor] of links) expect(anchors.get(anchor!)).toBe(label);
  });

  it("có bản PDF để tải", () => {
    expect(existsSync(`public${policyPdfPath(id)}`)).toBe(true);
  });
});

it("báo lỗi khi tiêu đề thiếu mã", () => {
  expect(() => parseClause("Hủy đặt phòng")).toThrow("thiếu mã điều khoản");
});
