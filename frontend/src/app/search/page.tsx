import type { Metadata } from "next";
import { connection } from "next/server";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FilterForm } from "@/components/search/filter-form";
import { cardListClass } from "@/components/property/media-row";
import { ResultCard } from "@/components/search/result-card";
import { SearchBox } from "@/components/search/search-box";
import { SortSelect } from "@/components/search/sort-select";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { LinkButton, buttonClass } from "@/components/ui/button";
import { Alert, EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { formatDate, todayInVietnam } from "@/lib/dates";
import { guestsLabel } from "@/lib/labels";
import { activeFilterCount, parseSearch, searchHref, toSearchQuery, type SearchFilters } from "@/lib/search-params";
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
  const destination = { text: city, city: filters.city };
  const today = todayInVietnam();
  const staySummary = [
    stay.dates ? `${formatDate(stay.dates.checkIn)} – ${formatDate(stay.dates.checkOut)}` : null,
    guestsLabel(stay.occupancy.adults, stay.occupancy.children),
    stay.occupancy.rooms > 1 ? `${stay.occupancy.rooms} phòng` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <SiteHeader returnTo={await currentPath()} />
      <main id="noi-dung">
        <div className="bg-brand-600 text-white [--focus-ring:white]">
          <div className="mx-auto max-w-page px-4 pt-1 pb-6">
            <div className="hidden lg:block">
              <SearchBox key={resultKey} initialDestination={destination} initialStay={stay} today={today} />
            </div>
            {/* Màn hình hẹp: gập ô tìm kiếm lại để kết quả hiện sớm hơn. */}
            <details className="lg:hidden" open={stay.datesError !== null}>
              <summary className="card flex min-h-15.5 list-none items-center justify-between gap-3 px-4 py-2 text-ink [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{city || "Tất cả điểm đến"}</span>
                  <span className="block text-sm text-muted">{staySummary}</span>
                </span>
                <span className="shrink-0 font-semibold text-brand-700">Sửa</span>
              </summary>
              <div className="mt-3">
                <SearchBox key={resultKey} initialDestination={destination} initialStay={stay} today={today} />
              </div>
            </details>
          </div>
        </div>

        <div className="mx-auto max-w-page px-4 py-8">
          {stay.datesError ? (
            <Alert tone="warning" title="Chưa kiểm tra được phòng còn" className="mb-6">
              {stay.datesError}
            </Alert>
          ) : null}

          <div className="grid gap-5 lg:grid-cols-[17rem_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-7">
            <h1 className="page-title lg:col-start-2">{city ? `Chỗ nghỉ tại ${city}` : "Tất cả chỗ nghỉ"}</h1>
            <aside
              aria-label="Bộ lọc"
              className="card hidden p-5.5 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block"
            >
              <p className="display text-xl">Bộ lọc</p>
              <FilterForm key={resultKey} filters={filters} stay={stay} amenities={amenities} />
            </aside>
            <details className="card group lg:hidden">
              <summary className="flex min-h-12 items-center justify-between rounded-card px-5 font-semibold">
                Bộ lọc{filterCount > 0 ? ` (${filterCount})` : ""}
                <ChevronDown aria-hidden className="size-5 text-muted group-open:rotate-180" />
              </summary>
              <div className="px-5 pb-5">
                <FilterForm key={resultKey} filters={filters} stay={stay} amenities={amenities} />
              </div>
            </details>
            <Suspense key={resultKey} fallback={<ResultsSkeleton />}>
              <Results filters={filters} stay={stay} />
            </Suspense>
          </div>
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
            <a href={searchHref(filters, stay)} className={buttonClass()}>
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
    <section aria-label="Kết quả tìm kiếm" className="flex min-w-0 flex-col gap-4 lg:col-start-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-lg font-medium text-muted">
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
      <ul className={cardListClass}>
        {page.items.map((property, index) => (
          <li key={property.id}>
            <ResultCard property={property} stay={stay} availability={availability} preload={index === 0} />
          </li>
        ))}
      </ul>
      <Pagination
        page={page.page}
        totalPages={page.totalPages}
        href={(target) => searchHref({ ...filters, page: target }, stay)}
      />
    </section>
  );
}

function Pagination({ page, totalPages, href }: { page: number; totalPages: number; href: (page: number) => string }) {
  if (totalPages <= 1) return null;
  const linkClass =
    "flex min-h-11 items-center rounded-control bg-white px-5 font-semibold text-brand-700 hover:bg-brand-50";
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
          <Skeleton key={item} className="h-60" />
        ))}
      </div>
    </Loading>
  );
}
