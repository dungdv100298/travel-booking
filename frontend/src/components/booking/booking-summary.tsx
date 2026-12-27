import type { ReactNode } from "react";
import { PropertyImage } from "@/components/property/property-image";
import { formatDateWithWeekday, nightsBetween } from "@/lib/dates";
import { guestsLabel } from "@/lib/labels";
import type { Stay } from "@/lib/stay";

type Props = {
  propertyName: string;
  address: string;
  image: string | null;
  roomName: string;
  stay: Stay;
  checkInTime: string;
  checkOutTime: string;
  children: ReactNode;
};

export function BookingSummaryCard({ propertyName, address, image, roomName, stay, checkInTime, checkOutTime, children }: Props) {
  return (
    <section aria-label="Tóm tắt đặt phòng" className="card p-3">
      <PropertyImage image={image} alt={propertyName} sizes="(min-width: 1024px) 360px, 100vw" className="h-32 rounded-photo sm:h-44" />
      <div className="flex flex-col gap-4 px-2 pt-4 pb-2 sm:px-3">
        <div>
          <h2 className="display text-2xl">{propertyName}</h2>
          <p className="text-sm text-muted">{address}</p>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-[0.9375rem]">
          <div>
            <dt className="text-sm text-muted">Nhận phòng</dt>
            <dd className="font-semibold">{formatDateWithWeekday(stay.checkIn)}</dd>
            <dd className="text-sm text-muted">Từ {checkInTime}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Trả phòng</dt>
            <dd className="font-semibold">{formatDateWithWeekday(stay.checkOut)}</dd>
            <dd className="text-sm text-muted">Trước {checkOutTime}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-sm text-muted">Phòng và khách</dt>
            <dd className="font-semibold">
              {roomName}, {stay.rooms} phòng, {nightsBetween(stay.checkIn, stay.checkOut)} đêm
            </dd>
            <dd>{guestsLabel(stay.adults, stay.children)}</dd>
          </div>
        </dl>
        <div className="border-t border-line pt-4">{children}</div>
      </div>
    </section>
  );
}
