import type { Metadata } from "next";
import { connection } from "next/server";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FilterForm } from "@/components/search/filter-form";
import { ResultCard } from "@/components/search/result-card";
import { SearchBox } from "@/components/search/search-box";
import { SortSelect } from "@/components/search/sort-select";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { LinkButton } from "@/components/ui/button";
import { Alert, EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { formatDate, todayInVietnam } from "@/lib/dates";
import { guestsLabel } from "@/lib/labels";
import {
  activeFilterCount,
  parseSearch,
  searchHref,
  toSearchQuery,
  type SearchFilters,
} from "@/lib/search-params";
import type { ParsedStay } from "@/lib/stay";
import { getAmenities, getAvailability, getPopularLocations, searchProperties } from "@/server/catalog";
import { errorMessage } from "@/lib/api/error";
import { currentPath } from "@/server/guard";

export const metadata: Metadata = { title: "Tìm chỗ nghỉ", robots: { index: false } };

const sortLabels = {
  RECOMMENDED: "Đề xuất",
  PRICE_ASC: "Giá tăng dần",
  PRICE_DESC: "Giá giảm dần",
} as const;

/** Đổi slug trên URL thành tên có dấu nếu biết, không thì giữ nguyên chữ khách gõ. */
async function cityName(city: string): Promise<string> {
  const locations = await getPopularLocations().catch(() => []);
  return locations.find((item) => item.citySlug === city)?.city ?? city.replaceAll("-", " ");
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  await connection();
  const { filters, stay } = parseSearch(await searchParams);
  const [amenities, city] = await Promise.all([getAmenities().catch(() => []), cityName(filters.city)]);
  const filterCount = activeFilterCount(filters);
  const resultKey = searchHref(filters, stay);

  return (
    <>
      <SiteHeader returnTo={await currentPath()} />
      <main id="noi-dung" className="mx-auto w-full max-w-6xl px-4 py-6">
        <h1 className="text-2xl font-bold">{city ? `Chỗ nghỉ tại ${city}` : "Tất cả chỗ nghỉ"}</h1>
        <p className="mt-1 text-muted">
          {stay.dates ? `${formatDate(stay.dates.checkIn)} – ${formatDate(stay.dates.checkOut)} · ` : ""}
          {guestsLabel(stay.occupancy.adults, stay.occupancy.children)}, {stay.occupancy.rooms} phòng
        </p>

        <details className="group my-4" open={stay.datesError !== null}>
          <summary className="flex min-h-11 w-fit items-center rounded-lg border border-control px-4 font-semibold hover:bg-surface">
            Sửa tìm kiếm
          </summary>
          <div className="mt-3 rounded-xl border border-line">
            <SearchBox
              key={resultKey}
              initialDestination={{ text: city, city: filters.city }}
              initialStay={stay}
              today={todayInVietnam()}
            />
          </div>
        </details>

        {stay.datesError ? (
          <Alert tone="warning" title="Chưa kiểm tra được phòng còn" className="mb-4">
            {stay.datesError}
          </Alert>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <aside aria-label="Bộ lọc" className="hidden lg:block">
            <FilterForm key={resultKey} filters={filters} stay={stay} amenities={amenities} />
          </aside>
          <details className="group rounded-xl border border-line lg:hidden">
            <summary className="flex min-h-11 items-center justify-between px-4 font-semibold">
              Bộ lọc{filterCount > 0 ? ` (${filterCount})` : ""}
              <ChevronDown aria-hidden className="size-5 text-muted group-open:rotate-180" />
            </summary>
            <div className="border-t border-line p-4">
              <FilterForm key={resultKey} filters={filters} stay={stay} amenities={amenities} />
            </div>
          </details>
          <Suspense key={resultKey} fallback={<ResultsSkeleton />}>
            <Results filters={filters} stay={stay} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

async function Results({ filters, stay }: { filters: SearchFilters; stay: ParsedStay }) {
  let page;
  try {
    page = await searchProperties(toSearchQuery(filters));
  } catch (error) {
    return (
      <div role="alert">
        <EmptyState
          title="Chưa tìm được chỗ nghỉ"
          action={
            // Tải lại cả trang để gửi lại đúng yêu cầu này.
            <a
              href={searchHref(filters, stay)}
              className="inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 font-semibold text-white"
            >
              Thử lại
            </a>
          }
        >
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  if (page.items.length === 0) {
    return (
      <EmptyState
        title="Không tìm thấy chỗ nghỉ phù hợp"
        action={
          <>
            <LinkButton href={searchHref({ city: filters.city }, stay)}>Đặt lại bộ lọc</LinkButton>
            <LinkButton href={searchHref({}, stay)} variant="secondary">
              Xem mọi thành phố
            </LinkButton>
          </>
        }
      >
        Thử bớt bộ lọc, đổi thành phố hoặc đổi ngày.
      </EmptyState>
    );
  }

  // Một lần gọi cho cả trang; mỗi thẻ chờ chung một promise.
  const availability = stay.dates
    ? getAvailability(
        page.items.map((item) => item.id),
        { ...stay.occupancy, ...stay.dates },
      )
    : null;
  // CardPrice tự xử lý lỗi; dòng này chỉ tránh cảnh báo unhandled rejection.
  availability?.catch(() => undefined);

  return (
    <section aria-label="Kết quả tìm kiếm" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="font-semibold">
          {page.totalItems} chỗ nghỉ
        </p>
        <SortSelect
          value={filters.sort}
          options={Object.entries(sortLabels).map(([value, label]) => ({
            value,
            label,
            href: searchHref({ ...filters, sort: value as SearchFilters["sort"], page: 1 }, stay),
          }))}
        />
      </div>
      {!stay.dates && !stay.datesError ? (
        <Alert>Chọn ngày nhận và trả phòng để xem giá và số phòng còn đúng ngày của bạn.</Alert>
      ) : null}
      <ul className="flex flex-col gap-4">
        {page.items.map((property, index) => (
          <li key={property.id}>
            <ResultCard property={property} stay={stay} availability={availability} preload={index === 0} />
          </li>
        ))}
      </ul>
      <Pagination page={page.page} totalPages={page.totalPages} href={(target) => searchHref({ ...filters, page: target }, stay)} />
    </section>
  );
}

function Pagination({ page, totalPages, href }: { page: number; totalPages: number; href: (page: number) => string }) {
  if (totalPages <= 1) return null;
  const linkClass = "flex min-h-11 items-center rounded-lg border border-control px-4 font-semibold hover:bg-surface";
  return (
    <nav aria-label="Phân trang" className="flex items-center justify-center gap-4 pt-2">
      {page > 1 ? (
        <Link href={href(page - 1)} className={linkClass}>
          Trang trước
        </Link>
      ) : null}
      <span aria-current="page">
        Trang {page}/{totalPages}
      </span>
      {page < totalPages ? (
        <Link href={href(page + 1)} className={linkClass}>
          Trang sau
        </Link>
      ) : null}
    </nav>
  );
}

function ResultsSkeleton() {
  return (
    <Loading label="Đang tìm chỗ nghỉ…">
      <div className="flex flex-col gap-4">
        {[1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-64" />
        ))}
      </div>
    </Loading>
  );
}
