import Link from "next/link";
import { connection } from "next/server";
import { PropertyCard } from "@/components/property/property-card";
import { SearchBox } from "@/components/search/search-box";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { todayInVietnam } from "@/lib/dates";
import { propertyTypeLabels } from "@/lib/labels";
import { searchHref } from "@/lib/search-params";
import type { PropertyType } from "@/lib/api/types";
import { parseStay } from "@/lib/stay";
import { getFeaturedProperties, getPopularLocations } from "@/server/catalog";

const defaultStay = parseStay({});

export default async function HomePage() {
  // Render theo request: CSP cần nonce, và build image không được phụ thuộc backend.
  await connection();
  // Một mục lỗi không làm hỏng ô tìm kiếm và phần còn lại của trang.
  const [featured, locations] = await Promise.allSettled([getFeaturedProperties(), getPopularLocations()]);

  return (
    <>
      <SiteHeader />
      <main id="noi-dung">
        <section className="bg-brand-800 py-12 text-white sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4">
            <h1 className="max-w-2xl text-3xl leading-tight font-bold text-balance sm:text-5xl sm:leading-tight">
              Đặt phòng khách sạn, homestay tại Việt Nam
            </h1>
            <SearchBox initialStay={defaultStay} today={todayInVietnam()} />
          </div>
        </section>

        {locations.status === "fulfilled" && locations.value.length > 0 ? (
          <section aria-labelledby="diem-den" className="mx-auto max-w-6xl px-4 pt-12">
            <h2 id="diem-den" className="mb-4 text-2xl font-bold">
              Điểm đến có nhiều chỗ nghỉ
            </h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {locations.value.map((location) => (
                <li key={location.citySlug}>
                  <Link
                    href={searchHref({ city: location.citySlug }, defaultStay)}
                    className="flex h-full min-h-16 flex-col justify-center rounded-xl border border-line px-4 py-3 hover:border-brand-600 hover:bg-brand-50"
                  >
                    <span className="font-semibold">{location.city}</span>
                    <span className="text-sm text-muted">{location.propertyCount} chỗ nghỉ</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="noi-bat" className="mx-auto max-w-6xl px-4 py-12">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="noi-bat" className="text-2xl font-bold">
              Chỗ nghỉ nổi bật
            </h2>
            <Link
              href={searchHref({}, defaultStay)}
              className="flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
          {featured.status === "rejected" ? (
            <Alert tone="error" title="Chưa tải được danh sách chỗ nghỉ">
              Bạn vẫn có thể tìm kiếm ở phía trên, hoặc tải lại trang sau ít phút.
            </Alert>
          ) : featured.value.length === 0 ? (
            <EmptyState title="Chưa có chỗ nghỉ nào">Danh sách sẽ hiện khi có chỗ nghỉ được duyệt.</EmptyState>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featured.value.map((property, index) => (
                <li key={property.id} className="grid">
                  <PropertyCard property={property} preload={index === 0} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <nav aria-labelledby="loai-hinh" className="mx-auto max-w-6xl px-4 pb-16">
          <h2 id="loai-hinh" className="mb-4 text-2xl font-bold">
            Tìm theo loại hình
          </h2>
          <ul className="flex flex-wrap gap-3">
            {(Object.entries(propertyTypeLabels) as [PropertyType, string][]).map(([type, label]) => (
              <li key={type}>
                <Link
                  href={searchHref({ type: [type] }, defaultStay)}
                  className="flex min-h-11 items-center rounded-full border border-control px-5 font-medium hover:border-brand-600 hover:bg-brand-50"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
      <SiteFooter />
    </>
  );
}
