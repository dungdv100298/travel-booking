import type { ReactNode } from "react";
import type { Image } from "@/lib/api/types";
import { PropertyImage } from "./property-image";

/** Danh sách các khối trắng, dùng với <MediaRow>. */
export const cardListClass = "flex flex-col gap-4";

type MediaRowProps = {
  image: Image | string | null | undefined;
  title: string;
  heading?: "h2" | "h3";
  badge?: ReactNode;
  children: ReactNode;
};

/** Một khối có ảnh: đặt phòng, chỗ nghỉ của supplier, hồ sơ chờ duyệt, loại phòng. */
export function MediaRow({ image, title, heading: Heading = "h2", badge, children }: MediaRowProps) {
  return (
    <article className="card grid gap-4 p-3 sm:grid-cols-[14rem_1fr] sm:gap-5">
      <PropertyImage
        image={image}
        alt={title}
        sizes="(min-width: 640px) 224px, 100vw"
        className="aspect-video rounded-photo sm:aspect-auto sm:min-h-44"
      />
      <div className="flex min-w-0 flex-col gap-1 px-2 pb-2 sm:px-0 sm:py-2 sm:pr-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Heading className="display text-xl">{title}</Heading>
          {badge}
        </div>
        {children}
      </div>
    </article>
  );
}
