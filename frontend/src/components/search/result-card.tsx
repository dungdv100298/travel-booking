import Link from "next/link";
import { Suspense } from "react";
import { AmenityChips, TypeAndStars, confirmationLabel } from "@/components/property/facts";
import { PriceFrom } from "@/components/property/property-card";
import { PropertyImage } from "@/components/property/property-image";
import { Badge, Skeleton } from "@/components/ui/feedback";
import type { PropertyAvailability, PropertySummary } from "@/lib/api/types";
import { nightsBetween } from "@/lib/dates";
import { cancellationPolicies, formatAddress } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { stayParams, type ParsedStay, type StayDates } from "@/lib/stay";

type ResultCardProps = {
  property: PropertySummary;
  stay: ParsedStay;
  /** null khi khách chưa chọn ngày. */
  availability: Promise<Map<number, PropertyAvailability>> | null;
  preload: boolean;
};

export function ResultCard({ property, stay, availability, preload }: ResultCardProps) {
  const href = `/property/${property.slug}?${stayParams(stay.occupancy, stay.dates)}`;
  return (
    <article className="card group relative grid gap-x-5 p-3 transition-shadow hover:shadow-float sm:grid-cols-[14rem_1fr] xl:grid-cols-[17rem_1fr_13.5rem]">
      <PropertyImage
        image={property.images[0]}
        alt={property.name}
        sizes="(min-width: 1280px) 272px, (min-width: 640px) 224px, 100vw"
        preload={preload}
        className="aspect-video rounded-photo sm:row-span-2 sm:aspect-auto sm:min-h-54 xl:row-span-1"
      />
      <div className="flex min-w-0 flex-col gap-1 px-2 pt-3 sm:px-0 sm:pt-2 sm:pr-3 xl:pr-0">
        <h2 className="display text-xl">
          <Link href={href} className="underline-offset-4 after:absolute after:inset-0 after:rounded-card group-hover:underline">
            {property.name}
          </Link>
        </h2>
        <TypeAndStars type={property.type} starRating={property.starRating} />
        <p className="text-sm text-muted">{formatAddress(property.address)}</p>
        <p className="my-1.5 text-[0.9375rem]">{property.shortDescription}</p>
        <AmenityChips amenities={property.amenities} limit={3} />
      </div>
      <div className="flex flex-col justify-between gap-3 px-2 pt-3 pb-2 sm:px-0 sm:pr-3 xl:border-l xl:border-line xl:pt-2 xl:pl-5">
        <p className="text-sm text-muted">
          {confirmationLabel(property.confirmationMode)}
          <br />
          Chính sách hủy: {cancellationPolicies[property.cancellationPolicy].label}
        </p>
        {availability && stay.dates ? (
          <Suspense fallback={<Skeleton className="h-16 w-40" />}>
            <CardPrice property={property} dates={stay.dates} availability={availability} />
          </Suspense>
        ) : (
          <PriceFrom amount={property.priceFrom} />
        )}
      </div>
    </article>
  );
}

async function CardPrice({
  property,
  dates,
  availability,
}: {
  property: PropertySummary;
  dates: StayDates;
  availability: Promise<Map<number, PropertyAvailability>>;
}) {
  // Chưa lấy được phòng còn thì vẫn hiện giá gốc, trang chi tiết sẽ kiểm tra lại.
  const result = await availability.catch(() => null);
  if (!result) {
    return (
      <div>
        <PriceFrom amount={property.priceFrom} />
        <p className="text-sm text-muted">Chưa kiểm tra được phòng còn</p>
      </div>
    );
  }

  const offers = (result.get(property.id)?.roomTypes ?? []).flatMap((room) =>
    room.bookable && room.price ? [{ price: room.price, availableRooms: room.availableRooms }] : [],
  );
  const best = offers.toSorted((a, b) => a.price.subtotal - b.price.subtotal)[0];
  if (!best) {
    return (
      <div className="flex flex-col gap-1">
        <Badge tone="danger">Hết phòng</Badge>
        <span className="text-sm text-muted">Mở trang để xem ngày khác</span>
      </div>
    );
  }
  return (
    <div>
      {best.availableRooms <= 3 ? (
        <p className="text-sm font-semibold text-red-700">Chỉ còn {best.availableRooms} phòng</p>
      ) : null}
      <PriceFrom amount={best.price.averageNightlyPrice} />
      <p className="text-sm text-muted">
        {nightsBetween(dates.checkIn, dates.checkOut)} đêm: {formatMoney(best.price.subtotal)}, chưa gồm thuế và phí
      </p>
    </div>
  );
}
