import clsx from "clsx";
import { ImageOff } from "lucide-react";
import Image from "next/image";
import type { Image as ApiImage } from "@/lib/api/types";
import { isAllowedImage } from "@/lib/image-hosts";

type PropertyImageProps = {
  image: ApiImage | string | null | undefined;
  /** Dùng khi ảnh không có chú thích. */
  alt: string;
  sizes: string;
  preload?: boolean;
  className?: string;
};

/** Ảnh từ host lạ không đi qua được bộ tối ưu ảnh, nên hiện khung thay thế thay vì ảnh vỡ. */
export function PropertyImage({ image, alt, sizes, preload = false, className }: PropertyImageProps) {
  const url = typeof image === "string" ? image : image?.url;
  const caption = typeof image === "string" ? null : image?.caption;
  return (
    <div className={clsx("relative overflow-hidden bg-slate-100", className)}>
      {url && isAllowedImage(url) ? (
        <Image src={url} alt={caption || alt} fill sizes={sizes} preload={preload} className="object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-muted">
          <ImageOff aria-hidden className="size-8" />
          <span className="sr-only">Chưa có ảnh</span>
        </div>
      )}
    </div>
  );
}
