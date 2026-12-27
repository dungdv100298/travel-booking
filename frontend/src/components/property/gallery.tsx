"use client";

import { ChevronLeft, ChevronRight, Images } from "lucide-react";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import type { Image } from "@/lib/api/types";
import { PropertyImage } from "./property-image";

const arrowClass =
  "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white hover:bg-brand-50";

export function Gallery({ images, name }: { images: Image[]; name: string }) {
  const [index, setIndex] = useState<number | null>(null);
  if (images.length === 0) return null;

  const move = (step: number) =>
    setIndex((current) => (current === null ? null : (current + step + images.length) % images.length));
  const current = index === null ? undefined : images[index];

  return (
    <div className="relative">
      <div className="grid gap-3 sm:grid-cols-4 sm:grid-rows-2">
        {images.slice(0, 5).map((image, position) => (
          <button
            key={`${position}-${image.url}`}
            type="button"
            onClick={() => setIndex(position)}
            aria-label={`Xem ảnh ${position + 1}: ${image.caption || name}`}
            className={
              position === 0
                ? "rounded-card sm:col-span-2 sm:row-span-2"
                : // Điện thoại chỉ hiện ảnh bìa; các ảnh khác xem trong khung phóng to.
                  "hidden rounded-card sm:block"
            }
          >
            <PropertyImage
              image={image}
              alt={name}
              sizes={position === 0 ? "(min-width: 640px) 50vw, 100vw" : "25vw"}
              preload={position === 0}
              className={position === 0 ? "h-72 rounded-card sm:h-111" : "h-54 rounded-card"}
            />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setIndex(0)}
        className="absolute right-3 bottom-3 flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-[0.9375rem] font-semibold hover:bg-brand-50"
      >
        <Images aria-hidden className="size-4" />
        Xem tất cả {images.length} ảnh
      </button>

      {current && index !== null ? (
        <Dialog title={`Ảnh ${index + 1}/${images.length}`} onClose={() => setIndex(null)}>
          <div
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") move(-1);
              if (event.key === "ArrowRight") move(1);
            }}
          >
            <div className="relative">
              <PropertyImage image={current} alt={name} sizes="(min-width: 640px) 512px, 100vw" className="h-72 rounded-photo sm:h-88" />
              <button type="button" aria-label="Ảnh trước" className={`${arrowClass} left-2`} onClick={() => move(-1)}>
                <ChevronLeft aria-hidden />
              </button>
              <button type="button" aria-label="Ảnh sau" className={`${arrowClass} right-2`} onClick={() => move(1)}>
                <ChevronRight aria-hidden />
              </button>
            </div>
            <p aria-live="polite" className="mt-3 min-h-6 text-center text-muted">
              {current.caption}
            </p>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
