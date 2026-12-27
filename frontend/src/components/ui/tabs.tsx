import clsx from "clsx";
import Link from "next/link";

type Tab = { href: string; label: string; current: boolean };

/** Các tab là link: mỗi tab có URL riêng. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto sm:gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          className={clsx(
            "flex min-h-11 shrink-0 items-center rounded-control px-3 sm:px-5 font-semibold focus-visible:-outline-offset-4",
            tab.current ? "bg-brand-600 text-white focus-visible:outline-white" : "text-brand-700 hover:bg-brand-50",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
