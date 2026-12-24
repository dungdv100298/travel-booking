import { Star } from "lucide-react";
import type { Amenity, ConfirmationMode, PropertyType } from "@/lib/api/types";
import { propertyTypeLabels } from "@/lib/labels";

export function TypeAndStars({ type, starRating }: { type: PropertyType; starRating: number | null }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
      {propertyTypeLabels[type]}
      {starRating ? (
        <span className="flex items-center" role="img" aria-label={`${starRating} sao`}>
          {Array.from({ length: starRating }, (_, index) => (
            <Star key={index} aria-hidden className="size-4 fill-amber-500 text-amber-500" />
          ))}
        </span>
      ) : null}
    </p>
  );
}

export function AmenityList({ amenities, limit }: { amenities: Amenity[]; limit?: number }) {
  const shown = limit ? amenities.slice(0, limit) : amenities;
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Tiện nghi">
      {shown.map((amenity) => (
        <li key={amenity.code} className="rounded-md bg-surface px-2 py-1 text-sm">
          {amenity.name}
        </li>
      ))}
    </ul>
  );
}

export function confirmationLabel(mode: ConfirmationMode): string {
  return mode === "INSTANT" ? "Xác nhận tức thì" : "Chỗ nghỉ xác nhận trong 24 giờ";
}
