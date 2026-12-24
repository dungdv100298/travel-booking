"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import type { Image } from "@/lib/api/types";
import { PropertyImage } from "./property-image";

const arrowClass =
  "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow";

export function Gallery({ images, name }: { images: Image[]; name: string }) {
  const [index, setIndex] = useState<number | null>(null);
  if (images.length === 0) return null;

  const move = (step: number) =>
    setIndex((current) => (current === null ? null : (current + step + images.length) % images.length));
  const current = index === null ? undefined : images[index];

  return (
    <>
      <div className="grid gap-2 sm:grid-cols-4 sm:grid-rows-2">
        {images.slice(0, 5).map((image, position) => (
          <button
            key={`${position}-${image.url}`}
            type="button"
            onClick={() => setIndex(position)}
            aria-label={`Xem ảnh ${position + 1}: ${image.caption || name}`}
            className={
              position === 0
                ? "sm:col-span-2 sm:row-span-2"
                : // Điện thoại chỉ hiện ảnh bìa; các ảnh khác xem trong khung phóng to.
                  "hidden sm:block"
            }
          >
            <PropertyImage
              image={image}
              alt={name}
              sizes={position === 0 ? "(min-width: 640px) 50vw, 100vw" : "25vw"}
              preload={position === 0}
              className={position === 0 ? "h-60 rounded-xl sm:h-100" : "h-49 rounded-xl"}
            />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setIndex(0)}
        className="mt-2 min-h-11 font-semibold text-brand-700 hover:underline"
      >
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
              <PropertyImage image={current} alt={name} sizes="(min-width: 640px) 512px, 100vw" className="h-72 rounded-lg sm:h-88" />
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
    </>
  );
}
