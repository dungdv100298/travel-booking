import Link from "next/link";
import type { PropertySummary } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { AmenityList, TypeAndStars } from "./facts";
import { PropertyImage } from "./property-image";

/** Thẻ dọc ở trang chủ. */
export function PropertyCard({ property, preload = false }: { property: PropertySummary; preload?: boolean }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white transition-shadow hover:shadow-lg">
      <PropertyImage
        image={property.images[0]}
        alt={property.name}
        sizes="(min-width: 1024px) 270px, (min-width: 640px) 50vw, 100vw"
        preload={preload}
        className="h-50"
      />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-lg font-semibold">
          {/* ::after phủ cả thẻ, nên bấm chỗ nào cũng mở được mà chỉ có một link. */}
          <Link href={`/property/${property.slug}`} className="after:absolute after:inset-0 group-hover:text-brand-700">
            {property.name}
          </Link>
        </h3>
        <TypeAndStars type={property.type} starRating={property.starRating} />
        <p className="text-sm text-muted">
          {property.address.district}, {property.address.city}
        </p>
        <AmenityList amenities={property.amenities} limit={3} />
        <PriceFrom amount={property.priceFrom} className="mt-auto pt-2" />
      </div>
    </article>
  );
}

export function PriceFrom({ amount, className }: { amount: number | null; className?: string }) {
  return (
    <p className={className}>
      {amount === null ? (
        <span className="text-muted">Chưa có giá</span>
      ) : (
        <>
          <span className="text-sm text-muted">từ </span>
          <strong className="text-xl text-brand-700">{formatMoney(amount)}</strong>
          <span className="text-sm text-muted">/đêm</span>
        </>
      )}
    </p>
  );
}
