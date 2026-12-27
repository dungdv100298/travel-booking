import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { Alert, Badge, EmptyState } from "@/components/ui/feedback";
import type { PropertyAvailability, PropertyDetail, RoomType } from "@/lib/api/types";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { stayParams, type Stay } from "@/lib/stay";
import { suggestOtherStays } from "@/server/catalog";

type AvailabilityPromise = Promise<Map<number, PropertyAvailability>>;

/** Giá và số phòng còn của một loại phòng, tải riêng với phần khung đã cache. */
export async function RoomOffer({
  property,
  room,
  stay,
  availability,
}: {
  property: PropertyDetail;
  room: RoomType;
  stay: Stay;
  availability: AvailabilityPromise;
}) {
  const result = await availability.catch(() => null);
  if (!result) {
    return <p className="text-sm text-muted">Chưa kiểm tra được phòng còn. Hãy tải lại trang.</p>;
  }
  const offer = result.get(property.id)?.roomTypes.find((item) => item.roomTypeId === room.id);
  if (!offer?.bookable || !offer.price) {
    const reason =
      offer?.reason === "CAPACITY_EXCEEDED"
        ? "Không đủ chỗ cho số khách này"
        : offer && offer.price === null
          ? "Chưa mở bán ngày này"
          : "Hết phòng";
    return <Badge tone="danger">{reason}</Badge>;
  }

  const params = stayParams(stay, stay);
  params.set("property", property.slug);
  params.set("roomType", String(room.id));
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className={offer.availableRooms <= 3 ? "text-sm font-semibold text-red-700" : "text-sm font-medium text-green-800"}>
          {offer.availableRooms <= 3 ? `Chỉ còn ${offer.availableRooms} phòng` : `Còn ${offer.availableRooms} phòng`}
        </p>
        <p>
          <strong className="text-2xl font-semibold text-brand-600 tabular-nums">{formatMoney(offer.price.averageNightlyPrice)}</strong>
          <span className="text-sm whitespace-nowrap text-muted"> /đêm</span>
        </p>
        <p className="text-sm text-muted">
          Tổng {formatMoney(offer.price.totalAmount)} cho {offer.price.nightlyPrices.length} đêm, gồm thuế và phí
        </p>
      </div>
      <LinkButton href={`/checkout?${params}`} prefetch={false}>
        <span>
          Chọn phòng<span className="sr-only"> {room.name}</span>
        </span>
      </LinkButton>
    </div>
  );
}

/** Chỉ hiện khi mọi loại phòng đều không đặt được trong ngày đã chọn. */
export async function SoldOutNotice({
  property,
  stay,
  availability,
}: {
  property: PropertyDetail;
  stay: Stay;
  availability: AvailabilityPromise;
}) {
  const result = await availability.catch(() => null);
  if (!result) {
    return (
      <Alert tone="error" title="Chưa kiểm tra được phòng còn">
        Hệ thống đặt phòng đang không phản hồi. Hãy tải lại trang sau ít phút.
      </Alert>
    );
  }
  const rooms = result.get(property.id)?.roomTypes ?? [];
  if (rooms.some((room) => room.bookable)) return null;
  if (rooms.length > 0 && rooms.every((room) => room.reason === "CAPACITY_EXCEEDED")) {
    return (
      <Alert tone="warning" title="Không loại phòng nào đủ chỗ cho số khách này">
        Hãy tăng số phòng hoặc giảm số khách.
      </Alert>
    );
  }

  const suggestions = await suggestOtherStays(
    property.roomTypes.map((room) => room.id),
    stay,
  );
  return (
    <Alert tone="warning" title="Hết phòng trong ngày bạn chọn">
      {suggestions.length > 0 ? (
        <>
          <p>Ngày gần nhất còn phòng:</p>
          <ul className="flex flex-col">
            {suggestions.map((item) => (
              <li key={item.checkIn}>
                <Link
                  href={`/property/${property.slug}?${stayParams(stay, item)}#phong`}
                  className="flex min-h-11 items-center font-semibold text-brand-700 underline"
                >
                  {formatDate(item.checkIn)} – {formatDate(item.checkOut)}, {formatMoney(item.averagePrice)}/đêm
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Hãy thử chọn ngày khác hoặc giảm số phòng.</p>
      )}
    </Alert>
  );
}

export function NoRoomTypes() {
  return <EmptyState title="Chỗ nghỉ này chưa có loại phòng nào đang bán" />;
}

