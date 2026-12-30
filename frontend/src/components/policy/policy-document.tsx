import { ChevronDown, Download } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { policyPdfPath, type Clause, type PolicyId } from "@/lib/policy";
import { getPolicy } from "@/server/policies";
import { PolicyBody } from "./policy-body";

export async function PolicyDocument({ id }: { id: PolicyId }) {
  const policy = await getPolicy(id);
  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="page-title">{policy.title}</h1>
          <p className="mt-2 text-muted">
            Phiên bản {policy.version}, có hiệu lực từ {formatDate(policy.effectiveDate)}
          </p>
        </div>
        <a href={policyPdfPath(id)} download className={buttonClass("secondary", "bg-white")}>
          <Download aria-hidden className="size-5" />
          Tải bản PDF
        </a>
      </div>

      <div className="grid gap-5 lg:grid-cols-[17rem_1fr] lg:items-start lg:gap-7">
        <details className="group card p-2 lg:hidden">
          <summary className="flex min-h-11 list-none items-center justify-between px-3 font-semibold [&::-webkit-details-marker]:hidden">
            Mục lục
            <ChevronDown aria-hidden className="size-5 text-muted group-open:rotate-180" />
          </summary>
          <Contents sections={policy.sections} />
        </details>
        <div className="sticky top-22 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto card p-3 lg:block">
          <p className="px-3 py-2 font-semibold">Mục lục</p>
          <Contents sections={policy.sections} />
        </div>
        <article data-prose className="min-w-0 card p-5 sm:p-8">
          <PolicyBody markdown={policy.body} />
        </article>
      </div>
    </>
  );
}

function Contents({ sections }: { sections: Clause[] }) {
  return (
    <nav aria-label="Mục lục">
      <ul>
        {sections.map(({ code, title, anchor }) => (
          <li key={code}>
            <a
              href={`#${anchor}`}
              className="flex min-h-11 items-center rounded-control px-3 py-1.5 text-[0.9375rem] leading-snug text-brand-700 hover:bg-brand-50"
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
