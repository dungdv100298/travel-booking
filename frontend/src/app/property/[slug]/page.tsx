import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AmenityList, TypeAndStars, confirmationLabel } from "@/components/property/facts";
import { Gallery } from "@/components/property/gallery";
import { PriceFrom } from "@/components/property/property-card";
import { PropertyImage } from "@/components/property/property-image";
import { NoRoomTypes, RoomOffer, SoldOutNotice } from "@/components/property/room-offer";
import { StayPicker } from "@/components/property/stay-picker";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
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
      <main id="noi-dung" className="mx-auto w-full max-w-6xl px-4 py-6">
        <div className="mb-4 flex flex-col gap-1">
          <h1 className="text-2xl font-bold sm:text-3xl">{property.name}</h1>
          <TypeAndStars type={property.type} starRating={property.starRating} />
          <p className="text-muted">{formatAddress(property.address)}</p>
        </div>
        <Gallery images={property.images} name={property.name} />

        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_340px] lg:items-start">
          <aside aria-label="Chọn ngày và số khách" className="rounded-xl border border-line p-4 lg:sticky lg:top-20 lg:order-2">
            <PriceFrom amount={property.priceFrom} className="mb-3" />
            <StayPicker key={stayKey} slug={property.slug} stay={parsed} today={todayInVietnam()} />
            <ul className="mt-3 text-sm text-muted">
              <li>{confirmationLabel(property.confirmationMode)}</li>
              <li>Chính sách hủy: {policy.label}</li>
            </ul>
          </aside>

          <div className="flex min-w-0 flex-col gap-10 lg:order-1">
            <section aria-labelledby="tong-quan">
              <h2 id="tong-quan" className="mb-3 text-xl font-bold">
                Tổng quan
              </h2>
              <p className="max-w-prose whitespace-pre-line">{property.description}</p>
            </section>

            {property.amenities.length + property.customAmenities.length > 0 ? (
              <section aria-labelledby="tien-nghi">
                <h2 id="tien-nghi" className="mb-3 text-xl font-bold">
                  Tiện nghi
                </h2>
                <AmenityList
                  amenities={[
                    ...property.amenities,
                    ...property.customAmenities.map((name) => ({ code: `custom-${name}`, name })),
                  ]}
                />
              </section>
            ) : null}

            <section aria-labelledby="phong" className="scroll-mt-20">
              <h2 id="phong" className="mb-3 scroll-mt-20 text-xl font-bold">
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
            </section>

            <section aria-labelledby="chinh-sach">
              <h2 id="chinh-sach" className="mb-3 text-xl font-bold">
                Chính sách
              </h2>
              <dl className="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2">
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
      </main>
      <SiteFooter />
    </>
  );
}

function RoomCard({ room, children }: { room: RoomType; children: React.ReactNode }) {
  return (
    <article className="grid overflow-hidden rounded-xl border border-line sm:grid-cols-[200px_1fr]">
      <PropertyImage
        image={room.images[0]}
        alt={room.name}
        sizes="(min-width: 640px) 200px, 100vw"
        className="h-44 sm:h-full"
      />
      <div className="flex min-w-0 flex-col gap-2 p-4">
        <h3 className="text-lg font-semibold">{room.name}</h3>
        <p className="text-sm text-muted">
          {[room.areaSqm ? `${room.areaSqm} m²` : null, room.bedType, `Tối đa ${guestsLabel(room.maxAdults, room.maxChildren)}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {room.description ? <p className="text-[0.9375rem]">{room.description}</p> : null}
        <AmenityList amenities={room.amenities} limit={6} />
        <div className="mt-auto border-t border-line pt-3">{children}</div>
      </div>
    </article>
  );
}
