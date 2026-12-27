import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import heroImage from "@/assets/hero.jpg";
import { PropertyCard } from "@/components/property/property-card";
import { PropertyImage } from "@/components/property/property-image";
import { SearchBox } from "@/components/search/search-box";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { Alert, EmptyState } from "@/components/ui/feedback";
import type { Location, PropertySummary } from "@/lib/api/types";
import { todayInVietnam } from "@/lib/dates";
import { searchHref } from "@/lib/search-params";
import { parseStay } from "@/lib/stay";
import { getFeaturedProperties, getPopularLocations } from "@/server/catalog";

const defaultStay = parseStay({});

/** Một ô lớn và bốn ô nhỏ vừa kín lưới. */
const MAX_DESTINATIONS = 5;

export default async function HomePage() {
  // Render theo request: CSP cần nonce, và build image không được phụ thuộc backend.
  await connection();
  // Một mục lỗi không làm hỏng ô tìm kiếm và phần còn lại của trang.
  const [featured, locations] = await Promise.allSettled([getFeaturedProperties(), getPopularLocations()]);
  const destinations = locations.status === "fulfilled" ? locations.value.slice(0, MAX_DESTINATIONS) : [];
  const properties = featured.status === "fulfilled" ? featured.value : [];

  return (
    <>
      <SiteHeader overlay />
      <main id="noi-dung" className="pb-16">
        <section className="relative isolate bg-brand-600 pt-28 pb-28 text-white sm:pt-36 sm:pb-40">
          <Image src={heroImage} alt="" fill sizes="100vw" preload className="-z-10 object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-brand-800/90 to-brand-600/25" />
          <div className="mx-auto max-w-page px-4">
            <h1 className="display max-w-2xl text-4xl sm:text-6xl">Tìm chỗ nghỉ khắp Việt Nam</h1>
            <p className="mt-3 text-lg">Giữ chỗ 15 phút, chưa trừ tiền.</p>
          </div>
        </section>
        <div className="relative mx-auto -mt-20 max-w-page px-4 sm:-mt-24">
          <SearchBox initialStay={defaultStay} today={todayInVietnam()} withTypes />
        </div>

        {destinations.length > 0 ? <Destinations locations={destinations} properties={properties} /> : null}

        <section aria-labelledby="noi-bat" className="mx-auto max-w-page px-4 pt-14">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="noi-bat" className="display text-2xl sm:text-3xl">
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
          ) : properties.length === 0 ? (
            <EmptyState title="Chưa có chỗ nghỉ nào">Danh sách sẽ hiện khi có chỗ nghỉ được duyệt.</EmptyState>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {properties.map((property) => (
                <li key={property.id} className="grid">
                  <PropertyCard property={property} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** Ô đầu tiên lớn; các ô sau tự giãn để lưới luôn kín, kể cả khi có ít điểm đến. */
function tileSpan(index: number, count: number): string {
  if (count === 1) return "lg:col-span-4";
  if (count === 2) return "lg:col-span-2";
  if (index === 0) return "lg:col-span-2 lg:row-span-2";
  if (count === 3 || (count === 4 && index === 3)) return "lg:col-span-2";
  return "";
}

/** Màn hình hẹp thì vuốt ngang. API chưa có ảnh thành phố nên mượn ảnh của một chỗ nghỉ ở đó. */
function Destinations({ locations, properties }: { locations: Location[]; properties: PropertySummary[] }) {
  return (
    <section aria-labelledby="diem-den" className="mx-auto max-w-page pt-12">
      <h2 id="diem-den" className="display mb-4 px-4 text-2xl sm:text-3xl">
        Điểm đến có nhiều chỗ nghỉ
      </h2>
      <ul className="flex gap-3 overflow-x-auto px-4 pb-1 lg:grid lg:auto-rows-[13rem] lg:grid-cols-4 lg:gap-4">
        {locations.map((location, index) => {
          const images = properties.find((item) => item.address.city === location.city)?.images;
          const large = index === 0 && locations.length > 2;
          return (
            <li key={location.citySlug} className={clsx("grid shrink-0", tileSpan(index, locations.length))}>
              <Link
                href={searchHref({ city: location.citySlug }, defaultStay)}
                className="group relative isolate flex h-48 w-40 items-end overflow-hidden rounded-card bg-brand-700 text-white focus-visible:-outline-offset-4 focus-visible:outline-white sm:w-56 lg:h-auto lg:w-auto"
              >
                {images?.length ? (
                  <PropertyImage
                    image={images[1] ?? images[0]}
                    alt=""
                    sizes={large ? "(min-width: 1024px) 580px, 224px" : "(min-width: 1024px) 285px, 224px"}
                    className="absolute! inset-0 -z-10 transition-transform duration-500 group-hover:scale-105"
                  />
                ) : null}
                <span className="flex w-full flex-col bg-linear-to-t from-brand-900/90 to-transparent px-4 pt-14 pb-3 lg:px-5 lg:pb-4">
                  <span className={clsx("display text-xl", large && "lg:text-4xl")}>
                    {location.city.replace(/^Thành phố /, "TP. ")}
                  </span>
                  <span className="text-sm">{location.propertyCount} chỗ nghỉ</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
