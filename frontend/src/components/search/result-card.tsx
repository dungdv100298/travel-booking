import { Check } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AmenityList, TypeAndStars, confirmationLabel } from "@/components/property/facts";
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
    <article className="relative grid overflow-hidden rounded-xl border border-line bg-white transition-shadow hover:shadow-lg sm:grid-cols-[240px_1fr]">
      <PropertyImage
        image={property.images[0]}
        alt={property.name}
        sizes="(min-width: 640px) 240px, 100vw"
        preload={preload}
        className="h-48 sm:h-full"
      />
      <div className="flex min-w-0 flex-col gap-2 p-4">
        <h2 className="text-lg font-semibold">
          <Link href={href} className="after:absolute after:inset-0 hover:text-brand-700">
            {property.name}
          </Link>
        </h2>
        <TypeAndStars type={property.type} starRating={property.starRating} />
        <p className="text-sm text-muted">{formatAddress(property.address)}</p>
        <p className="text-[0.9375rem]">{property.shortDescription}</p>
        <AmenityList amenities={property.amenities} limit={5} />
        <ul className="text-sm text-green-800">
          <li className="flex items-center gap-1.5">
            <Check aria-hidden className="size-4" />
            {confirmationLabel(property.confirmationMode)}
          </li>
          <li className="flex items-center gap-1.5">
            <Check aria-hidden className="size-4" />
            Chính sách hủy: {cancellationPolicies[property.cancellationPolicy].label}
          </li>
        </ul>
        <div className="mt-auto flex justify-end pt-2 text-right">
          {availability && stay.dates ? (
            <Suspense fallback={<Skeleton className="h-14 w-40" />}>
              <CardPrice property={property} dates={stay.dates} availability={availability} />
            </Suspense>
          ) : (
            <PriceFrom amount={property.priceFrom} />
          )}
        </div>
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
      <div className="flex flex-col items-end gap-1">
        <Badge tone="danger">Hết phòng</Badge>
        <span className="text-sm text-muted">Mở trang để xem ngày khác</span>
      </div>
    );
  }
  return (
    <div>
      <PriceFrom amount={best.price.averageNightlyPrice} />
      <p className="text-sm text-muted">
        {nightsBetween(dates.checkIn, dates.checkOut)} đêm: {formatMoney(best.price.subtotal)}, chưa gồm thuế và phí
      </p>
      {best.availableRooms <= 3 ? (
        <p className="text-sm font-semibold text-red-700">Chỉ còn {best.availableRooms} phòng</p>
      ) : null}
    </div>
  );
}
