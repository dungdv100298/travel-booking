// Tạo PDF chính sách từ content/policies. Chạy lại mỗi khi sửa nội dung: `pnpm gen:policies`.
// Cần Chromium của Playwright và mạng để tải phông Lexend.
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { parseClause, parsePolicy, policyIds, policyPdfPath } from "../src/lib/policy.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

const styles = `
  * { box-sizing: border-box; }
  body { margin: 0; color: #0c2a4a; font: 400 10pt/1.6 Lexend, sans-serif; }
  h1 { margin: 0; color: #0b57bd; font-size: 25pt; font-weight: 600; line-height: 1.25; }
  .meta { margin: 6pt 0 0; color: #4a6482; }
  .toc { margin: 22pt 0 0; padding: 14pt 18pt; border-radius: 10pt; background: #f3f8fd; }
  .toc p { margin: 0 0 6pt; font-weight: 600; }
  .toc ul { margin: 0; padding: 0; list-style: none; columns: 2; column-gap: 20pt; }
  .toc li { break-inside: avoid; padding: 2.5pt 0; }
  h2, h3 { break-after: avoid; line-height: 1.35; font-weight: 600; }
  h2 { margin: 24pt 0 0; padding-top: 14pt; border-top: 1pt solid #dce8f4; color: #0b57bd; font-size: 16pt; }
  h3 { margin: 15pt 0 0; font-size: 11.5pt; }
  p, ul, ol, table { margin: 6pt 0 0; }
  ul, ol { padding-left: 16pt; }
  li { margin-top: 2pt; }
  a { color: #0b4a9e; text-decoration: none; white-space: nowrap; }
  .toc a { white-space: normal; }
  table { break-inside: avoid; width: 100%; border-collapse: collapse; font-size: 9pt; line-height: 1.45; }
  th, td { padding: 5pt 7pt; border: 0.75pt solid #c9dff5; text-align: left; vertical-align: top; }
  th { background: #e2f0ff; font-weight: 600; }
`;

const heading = (tag) =>
  function Heading({ children }) {
    const { code, title, anchor } = parseClause(String(children));
    return h(tag, { id: anchor }, `${code} ${title}`);
  };

function html(policy) {
  const date = policy.effectiveDate.split("-").reverse().join("/");
  const body = renderToStaticMarkup(
    h(
      "main",
      null,
      h("h1", null, policy.title),
      h("p", { className: "meta" }, `TravelBook. Phiên bản ${policy.version}, có hiệu lực từ ${date}`),
      h(
        "nav",
        { className: "toc" },
        h("p", null, "Mục lục"),
        h("ul", null, policy.sections.map(({ code, title, anchor }) =>
          h("li", { key: code }, h("a", { href: `#${anchor}` }, `${code} ${title}`)),
        )),
      ),
      h(Markdown, { remarkPlugins: [remarkGfm], components: { h2: heading("h2"), h3: heading("h3") } }, policy.body),
    ),
  );
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${policy.title}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;600&display=block">
<style>${styles}</style></head><body>${body}</body></html>`;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const id of policyIds) {
    const policy = parsePolicy(await readFile(`${root}content/policies/${id}.md`, "utf8"));
    await page.setContent(html(policy), { waitUntil: "networkidle" });
    const fontReady = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some((font) => font.family === "Lexend" && font.status === "loaded");
    });
    if (!fontReady) throw new Error("Không tải được phông Lexend, kiểm tra kết nối mạng");
    const target = `${root}public${policyPdfPath(id)}`;
    await mkdir(`${root}public/policies`, { recursive: true });
    await page.pdf({
      path: target,
      format: "A4",
      margin: { top: "18mm", bottom: "20mm", left: "18mm", right: "18mm" },
      printBackground: true,
      outline: true,
      tagged: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `<div style="width:100%;padding:0 18mm;display:flex;justify-content:space-between;font:8px Arial,sans-serif;color:#4a6482">
        <span>${policy.title}, phiên bản ${policy.version}</span>
        <span><span class="pageNumber"></span>/<span class="totalPages"></span></span></div>`,
    });
    console.log(`Đã ghi public${policyPdfPath(id)}`);
  }
} finally {
  await browser.close();
}
