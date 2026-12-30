import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AmenityLine, AmenityList, TypeAndStars, confirmationLabel } from "@/components/property/facts";
import { Gallery } from "@/components/property/gallery";
import { PriceFrom } from "@/components/property/property-card";
import { MediaRow, cardListClass } from "@/components/property/media-row";
import { NoRoomTypes, RoomOffer, SoldOutNotice } from "@/components/property/room-offer";
import { StayPicker } from "@/components/property/stay-picker";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { LinkButton } from "@/components/ui/button";
import { Alert, Loading, Skeleton } from "@/components/ui/feedback";
import type { RoomType } from "@/lib/api/types";
import { todayInVietnam } from "@/lib/dates";
import { cancellationPolicies, formatAddress, guestsLabel } from "@/lib/labels";
import { parseStay, stayParams } from "@/lib/stay";
import { getAvailability, getPropertyDetail } from "@/server/catalog";
import { currentPath } from "@/server/guard";

export async function generateMetadata({ params }: PageProps<"/property/[slug]">): Promise<Metadata> {
  const property = await getPropertyDetail((await params).slug);
  if (!property) return { title: "Không tìm thấy chỗ nghỉ" };
  return {
    title: `${property.name}, ${property.address.city}`,
    description: property.shortDescription,
    alternates: { canonical: `/property/${property.slug}` },
  };
}

export default async function PropertyPage({ params, searchParams }: PageProps<"/property/[slug]">) {
  await connection();
  const property = await getPropertyDetail((await params).slug);
  if (!property) notFound();

  const parsed = parseStay(await searchParams);
  const stay = parsed.dates ? { ...parsed.occupancy, ...parsed.dates } : null;
  const stayKey = stayParams(parsed.occupancy, parsed.dates).toString();
  const availability = stay ? getAvailability([property.id], stay) : null;
  // Các component con tự xử lý lỗi; dòng này chỉ tránh cảnh báo unhandled rejection.
  availability?.catch(() => undefined);
  const policy = cancellationPolicies[property.cancellationPolicy];

  return (
    <>
      <SiteHeader returnTo={await currentPath()} />
      <main id="noi-dung">
        <div className="mx-auto w-full max-w-page px-4 py-8">
          <div className="mb-5 flex flex-col gap-1.5">
            <h1 className="display text-3xl sm:text-5xl">{property.name}</h1>
            <TypeAndStars type={property.type} starRating={property.starRating} />
            <p className="text-muted">{formatAddress(property.address)}</p>
          </div>
          <Gallery images={property.images} name={property.name} />

          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_21.5rem] lg:items-start">
            <aside
              aria-label="Chọn ngày và số khách"
              className="card p-5 shadow-float lg:sticky lg:top-22 lg:order-2 lg:p-6"
            >
              <PriceFrom amount={property.priceFrom} className="mb-3" />
              <StayPicker key={stayKey} slug={property.slug} stay={parsed} today={todayInVietnam()} />
              <ul className="mt-4 flex flex-col gap-0.5 text-sm text-muted">
                <li>{confirmationLabel(property.confirmationMode)}</li>
                <li>Chính sách hủy: {policy.label}</li>
              </ul>
            </aside>

            <div className="flex min-w-0 flex-col gap-10 lg:order-1">
              <section aria-labelledby="tong-quan">
                <h2 id="tong-quan" className="mb-3 display text-2xl">
                  Tổng quan
                </h2>
                <p className="mb-5 max-w-prose leading-relaxed whitespace-pre-line">{property.description}</p>
                <AmenityList
                  amenities={[
                    ...property.amenities,
                    ...property.customAmenities.map((name) => ({ code: `custom-${name}`, name })),
                  ]}
                />
              </section>

              <section aria-labelledby="phong">
                <h2 id="phong" className="mb-4 display text-2xl">
                  Chọn phòng
                </h2>
                <div className="flex flex-col gap-4">
                  {stay && availability ? (
                    <Suspense key={stayKey} fallback={null}>
                      <SoldOutNotice property={property} stay={stay} availability={availability} />
                    </Suspense>
                  ) : (
                    <Alert>Chọn ngày nhận và trả phòng để xem giá và số phòng còn.</Alert>
                  )}
                  {property.roomTypes.length === 0 ? <NoRoomTypes /> : null}
                  <div className={property.roomTypes.length > 0 ? cardListClass : undefined}>
                    {property.roomTypes.map((room) => (
                      <RoomCard key={room.id} room={room}>
                        {stay && availability ? (
                          <Suspense
                            key={stayKey}
                            fallback={
                              <Loading label="Đang kiểm tra phòng còn…">
                                <Skeleton className="h-16" />
                              </Loading>
                            }
                          >
                            <RoomOffer property={property} room={room} stay={stay} availability={availability} />
                          </Suspense>
                        ) : (
                          <PriceFrom amount={room.basePrice} />
                        )}
                      </RoomCard>
                    ))}
                  </div>
                </div>
              </section>

              <section aria-labelledby="chinh-sach">
                <h2 id="chinh-sach" className="mb-4 display text-2xl">
                  Chính sách
                </h2>
                <dl className="card grid gap-x-10 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
                  <div>
                    <dt className="font-semibold">Nhận phòng</dt>
                    <dd>Từ {property.checkInTime}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Trả phòng</dt>
                    <dd>Trước {property.checkOutTime}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-semibold">Hủy phòng: {policy.label}</dt>
                    <dd>
                      <ul className="list-disc pl-5">
                        {policy.rules.map((rule) => (
                          <li key={rule}>{rule}</li>
                        ))}
                        <li>Phí dịch vụ không được hoàn</li>
                      </ul>
                      <p className="mt-2">
                        <Link href="/policies#kh-5" className="font-semibold text-brand-700 hover:underline">
                          Cách tính ngày, ví dụ và các trường hợp được hoàn thêm
                        </Link>
                      </p>
                    </dd>
                  </div>
                  {property.houseRules.length > 0 ? (
                    <div className="sm:col-span-2">
                      <dt className="font-semibold">Nội quy</dt>
                      <dd>
                        <ul className="list-disc pl-5">
                          {property.houseRules.map((rule) => (
                            <li key={rule}>{rule}</li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </section>
            </div>
          </div>
        </div>
        {/* Màn hình hẹp: giá và lối tắt tới danh sách phòng luôn trong tầm tay. */}
        <div className="sticky bottom-0 z-20 flex items-center justify-between gap-3 rounded-t-card bg-white px-5 py-3 shadow-[0_-12px_30px_-18px_rgb(12_42_74/0.45)] lg:hidden">
          <PriceFrom amount={property.priceFrom} />
          <LinkButton href="#phong">Xem phòng</LinkButton>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

function RoomCard({ room, children }: { room: RoomType; children: React.ReactNode }) {
  return (
    <MediaRow image={room.images[0]} title={room.name} heading="h3">
      <p className="text-muted">
        {[
          room.areaSqm ? `${room.areaSqm} m²` : null,
          room.bedType,
          `tối đa ${guestsLabel(room.maxAdults, room.maxChildren)}`,
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
      {room.description ? <p className="text-[0.9375rem]">{room.description}</p> : null}
      <AmenityLine amenities={room.amenities} limit={6} />
      <div className="mt-auto pt-4">{children}</div>
    </MediaRow>
  );
}
