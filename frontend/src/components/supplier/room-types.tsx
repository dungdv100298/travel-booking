"use client";

import { useState } from "react";
import { PropertyImage } from "@/components/property/property-image";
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
        <h2 id="loai-phong" className="text-xl font-bold">
          Loại phòng
        </h2>
        {property.roomTypes.length > 0 ? addButton : null}
      </div>
      {property.roomTypes.length === 0 ? (
        <EmptyState title="Chưa có loại phòng nào" action={addButton}>
          Thêm loại phòng, sau đó mở bán từng ngày ở mục Lịch giá.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {property.roomTypes.map((room) => (
            <li key={room.id} className="grid overflow-hidden rounded-xl border border-line sm:grid-cols-[180px_1fr]">
              <PropertyImage
                image={room.images[0]}
                alt={room.name}
                sizes="(min-width: 640px) 180px, 100vw"
                className="h-32 sm:h-full"
              />
              <div className="flex min-w-0 flex-col gap-1 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-lg font-semibold">{room.name}</h3>
                  <Badge tone={room.active ? "success" : "neutral"}>{room.active ? "Đang bán" : "Ngừng bán"}</Badge>
                </div>
                <p className="text-muted">
                  {[room.areaSqm ? `${room.areaSqm} m²` : null, room.bedType, guestsLabel(room.maxAdults, room.maxChildren)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>
                  {room.totalRooms} phòng, giá gốc {formatMoney(room.basePrice)}/đêm
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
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
              </div>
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
