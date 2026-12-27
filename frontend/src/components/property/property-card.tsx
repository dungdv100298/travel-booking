import Link from "next/link";
import type { PropertySummary } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { TypeAndStars } from "./facts";
import { PropertyImage } from "./property-image";

/** Thẻ dọc ở trang chủ. */
export function PropertyCard({ property }: { property: PropertySummary }) {
  return (
    <article className="card group relative flex flex-col p-2.5 pb-4 transition-shadow hover:shadow-float">
      <PropertyImage
        image={property.images[0]}
        alt={property.name}
        sizes="(min-width: 1024px) 265px, (min-width: 640px) 50vw, 100vw"
        className="aspect-3/2 rounded-photo"
      />
      <div className="flex flex-1 flex-col gap-0.5 px-2 pt-3">
        <h3 className="display text-lg">
          {/* ::after phủ cả thẻ, nên bấm chỗ nào cũng mở được mà chỉ có một link. */}
          <Link
            href={`/property/${property.slug}`}
            className="underline-offset-4 after:absolute after:inset-0 after:rounded-card group-hover:underline"
          >
            {property.name}
          </Link>
        </h3>
        <p className="text-sm text-muted">
          {property.address.district}, {property.address.city}
        </p>
        <TypeAndStars type={property.type} starRating={property.starRating} />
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
          <strong className="text-xl font-semibold text-brand-600 tabular-nums">{formatMoney(amount)}</strong>
          <span className="text-sm whitespace-nowrap text-muted"> /đêm</span>
        </>
      )}
    </p>
  );
}
