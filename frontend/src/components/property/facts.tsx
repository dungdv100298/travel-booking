import {
  AirVent,
  ArrowUpDown,
  Bath,
  Bus,
  Check,
  CircleParking,
  Coffee,
  ConciergeBell,
  CookingPot,
  Dumbbell,
  Flower2,
  PawPrint,
  Star,
  Tv,
  Umbrella,
  Users,
  UtensilsCrossed,
  WashingMachine,
  WavesLadder,
  Wifi,
  Wine,
  type LucideIcon,
} from "lucide-react";
import type { Amenity, ConfirmationMode, PropertyType } from "@/lib/api/types";
import { propertyTypeLabels } from "@/lib/labels";

export function TypeAndStars({ type, starRating }: { type: PropertyType; starRating: number | null }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
      {propertyTypeLabels[type]}
      {starRating ? (
        <span className="flex items-center" role="img" aria-label={`${starRating} sao`}>
          {Array.from({ length: starRating }, (_, index) => (
            <Star key={index} aria-hidden className="size-3.5 fill-star text-star" />
          ))}
        </span>
      ) : null}
    </p>
  );
}

/** Mã không có trong bảng (tiện nghi mới hoặc do chủ chỗ nghỉ tự nhập) dùng dấu tích. */
const amenityIcons: Record<string, LucideIcon> = {
  WIFI: Wifi,
  POOL: WavesLadder,
  BREAKFAST: Coffee,
  PARKING: CircleParking,
  GYM: Dumbbell,
  SPA: Flower2,
  RESTAURANT: UtensilsCrossed,
  BAR: Wine,
  MINIBAR: Wine,
  AIRPORT_SHUTTLE: Bus,
  BEACH_ACCESS: Umbrella,
  SEA_VIEW: Umbrella,
  ELEVATOR: ArrowUpDown,
  LAUNDRY: WashingMachine,
  KITCHEN: CookingPot,
  PET_FRIENDLY: PawPrint,
  FAMILY_ROOM: Users,
  RECEPTION_24H: ConciergeBell,
  AIR_CONDITIONING: AirVent,
  TV: Tv,
  BATHTUB: Bath,
  JACUZZI: Bath,
};

/** Danh sách đầy đủ, ở trang chi tiết và trang duyệt. */
export function AmenityList({ amenities }: { amenities: Amenity[] }) {
  if (amenities.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Tiện nghi">
      {amenities.map((amenity) => {
        const Icon = amenityIcons[amenity.code] ?? Check;
        return (
          <li
            key={amenity.code}
            className="flex items-center gap-2 rounded-full bg-brand-50 px-4 py-2 text-[0.9375rem] font-medium text-brand-700"
          >
            <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
            {amenity.name}
          </li>
        );
      })}
    </ul>
  );
}

/** Vài tiện nghi đầu, cho thẻ kết quả tìm kiếm. */
export function AmenityChips({ amenities, limit }: { amenities: Amenity[]; limit: number }) {
  if (amenities.length === 0) return null;
  const rest = amenities.length - limit;
  return (
    <ul className="flex flex-wrap gap-1.5 text-sm font-medium" aria-label="Tiện nghi">
      {amenities.slice(0, limit).map((amenity) => (
        <li key={amenity.code} className="rounded-full bg-brand-50 px-3 py-1 text-brand-700">
          {amenity.name}
        </li>
      ))}
      {rest > 0 ? (
        <li className="px-1 py-1 text-muted">
          +{rest}
          <span className="sr-only"> tiện nghi khác</span>
        </li>
      ) : null}
    </ul>
  );
}

/** Vài tiện nghi đầu trên một dòng chữ, cho loại phòng. */
export function AmenityLine({ amenities, limit }: { amenities: Amenity[]; limit: number }) {
  if (amenities.length === 0) return null;
  const rest = amenities.length - limit;
  return (
    <p className="text-[0.9375rem] text-muted">
      {amenities
        .slice(0, limit)
        .map(({ name }) => name)
        .join(", ")}
      {rest > 0 ? ` và ${rest} tiện nghi khác` : ""}
    </p>
  );
}

export function confirmationLabel(mode: ConfirmationMode): string {
  return mode === "INSTANT" ? "Xác nhận tức thì" : "Chỗ nghỉ xác nhận trong 24 giờ";
}
