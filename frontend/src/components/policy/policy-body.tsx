import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { parseClause } from "@/lib/policy";

function ClauseHeading({ level, children }: { level: 2 | 3; children: React.ReactNode }) {
  const { code, title, anchor } = parseClause(String(children));
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <Heading
      id={anchor}
      className={
        level === 2
          ? "mt-12 border-t border-line pt-8 display text-2xl first:mt-0 sm:text-[1.75rem]"
          : "mt-7 text-lg leading-snug font-semibold"
      }
    >
      <span className="mb-0.5 block text-sm font-medium tracking-normal text-muted tabular-nums">{code}</span>
      {title}
    </Heading>
  );
}

const components: Components = {
  h2: ({ children }) => <ClauseHeading level={2}>{children}</ClauseHeading>,
  h3: ({ children }) => <ClauseHeading level={3}>{children}</ClauseHeading>,
  p: ({ children }) => <p className="mt-3 max-w-prose leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="mt-3 max-w-prose list-disc space-y-1.5 pl-5 leading-relaxed">{children}</ul>,
  ol: ({ children }) => <ol className="mt-3 max-w-prose list-decimal space-y-1.5 pl-5 leading-relaxed">{children}</ol>,
  a: ({ href, children }) => (
    <a href={href} className="font-medium text-brand-700 whitespace-nowrap underline underline-offset-2 hover:no-underline">
      {children}
    </a>
  ),
  // Bảng từ 4 cột rộng hơn màn hình điện thoại nên cuộn trong khung; tabIndex để cuộn được bằng bàn phím.
  table: ({ children }) => (
    <div role="region" aria-label="Bảng" tabIndex={0} className="mt-4 overflow-x-auto rounded-photo bg-surface">
      <table className="w-full border-collapse has-[th:nth-child(4)]:min-w-xl text-left text-[0.9375rem]">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-brand-100 px-4 py-3 align-bottom font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-line px-4 py-3 align-top">{children}</td>,
};

export function PolicyBody({ markdown }: { markdown: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={components}>
      {markdown}
    </Markdown>
  );
}
