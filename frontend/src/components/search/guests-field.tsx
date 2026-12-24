"use client";

import { Users } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Stepper } from "@/components/ui/stepper";
import { guestsLabel } from "@/lib/labels";
import { MAX_GUESTS, MAX_ROOMS, type Occupancy } from "@/lib/stay";

export function GuestsField({ value, onChange }: { value: Occupancy; onChange: (value: Occupancy) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex min-h-14 w-full items-center gap-2 rounded-lg border border-control bg-white px-3 py-2 text-left"
      >
        <Users aria-hidden className="size-5 shrink-0 text-muted" />
        <span className="flex flex-col">
          <span className="text-sm text-muted">Khách</span>
          <span className="font-medium">
            {guestsLabel(value.adults, value.children)}, {value.rooms} phòng
          </span>
        </span>
      </button>
      {open ? (
        <Dialog title="Số khách và số phòng" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-5">
            <Stepper
              label="Người lớn"
              hint="Từ 13 tuổi"
              value={value.adults}
              min={1}
              max={MAX_GUESTS}
              onChange={(adults) => onChange({ ...value, adults })}
            />
            <Stepper
              label="Trẻ em"
              hint="Dưới 13 tuổi"
              value={value.children}
              min={0}
              max={MAX_GUESTS}
              onChange={(children) => onChange({ ...value, children })}
            />
            <Stepper
              label="Phòng"
              value={value.rooms}
              min={1}
              max={MAX_ROOMS}
              onChange={(rooms) => onChange({ ...value, rooms })}
            />
            <Button onClick={() => setOpen(false)}>Xong</Button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
