"use client";

import { useState } from "react";
import { MediaRow, cardListClass } from "@/components/property/media-row";
import { Button, LinkButton } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/feedback";
import type { ManagedProperty, ManagedRoomType } from "@/lib/api/types";
import { guestsLabel } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { RoomTypeDialog } from "./room-type-dialog";

export function RoomTypes({ property }: { property: ManagedProperty }) {
  const [editing, setEditing] = useState<ManagedRoomType | "new" | null>(null);
  const addButton = <Button onClick={() => setEditing("new")}>Thêm loại phòng</Button>;

  return (
    <section aria-labelledby="loai-phong" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="loai-phong" className="display text-2xl">
          Loại phòng
        </h2>
        {property.roomTypes.length > 0 ? addButton : null}
      </div>
      {property.roomTypes.length === 0 ? (
        <EmptyState title="Chưa có loại phòng nào" action={addButton}>
          Thêm loại phòng, sau đó mở bán từng ngày ở mục Lịch giá.
        </EmptyState>
      ) : (
        <ul className={cardListClass}>
          {property.roomTypes.map((room) => (
            <li key={room.id}>
              <MediaRow
                image={room.images[0]}
                title={room.name}
                heading="h3"
                badge={<Badge tone={room.active ? "success" : "neutral"}>{room.active ? "Đang bán" : "Ngừng bán"}</Badge>}
              >
                <p className="text-muted">
                  {[room.areaSqm ? `${room.areaSqm} m²` : null, room.bedType, guestsLabel(room.maxAdults, room.maxChildren)]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <p>
                  {room.totalRooms} phòng, giá gốc {formatMoney(room.basePrice)}/đêm
                </p>
                <div className="mt-auto flex pt-3 flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setEditing(room)} aria-label={`Chỉnh sửa ${room.name}`}>
                    Chỉnh sửa
                  </Button>
                  <LinkButton
                    href={`/supplier/properties/${property.id}/calendar?roomType=${room.id}`}
                    variant="ghost"
                    aria-label={`Lịch giá của ${room.name}`}
                  >
                    Lịch giá
                  </LinkButton>
                </div>
              </MediaRow>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <RoomTypeDialog
          propertyId={property.id}
          room={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </section>
  );
}
