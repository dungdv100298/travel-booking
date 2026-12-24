"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import clsx from "clsx";
import Link from "next/link";
import { PriceFrom } from "@/components/property/property-card";
import { PropertyImage } from "@/components/property/property-image";
import { useApi } from "@/components/session/providers";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Badge, EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { unwrap } from "@/lib/api/error";
import type { ManagedPropertySummary, PropertyStatus } from "@/lib/api/types";
import { formatDateTime } from "@/lib/dates";
import { formatAddress, propertyStatusLabels, propertyTypeLabels } from "@/lib/labels";
import { queueTabs } from "./queue-tabs";

export function QueueTabs({ current }: { current: PropertyStatus }) {
  return (
    <nav aria-label="Lọc theo trạng thái" className="flex overflow-x-auto border-b border-line">
      {queueTabs.map((tab) => (
        <Link
          key={tab.status}
          href={`/admin/listings?tab=${tab.slug}`}
          aria-current={tab.status === current ? "page" : undefined}
          className={clsx(
            "flex min-h-11 shrink-0 items-center border-b-2 px-4 font-semibold",
            tab.status === current ? "border-brand-600 text-brand-700" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function ListingQueue({ status }: { status: PropertyStatus }) {
  const api = useApi();
  const query = useInfiniteQuery({
    queryKey: ["admin-listings", status],
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/api/v1/admin/properties", { params: { query: { status, cursor: pageParam ?? undefined } }, signal }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });

  if (query.isPending) {
    return (
      <Loading label="Đang tải hàng đợi…">
        <Skeleton className="h-40" />
      </Loading>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const listings = query.data.pages.flatMap((page) => page.items);
  if (listings.length === 0) {
    return <EmptyState title={queueTabs.find((tab) => tab.status === status)?.empty ?? "Danh sách trống"} />;
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {listings.map((listing) => (
          <li key={listing.id}>
            <ListingRow listing={listing} />
          </li>
        ))}
      </ul>
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          className="self-center"
          pending={query.isFetchingNextPage}
          pendingLabel="Đang tải…"
          onClick={() => void query.fetchNextPage()}
        >
          Xem thêm
        </Button>
      ) : null}
    </div>
  );
}

function ListingRow({ listing }: { listing: ManagedPropertySummary }) {
  const status = propertyStatusLabels[listing.status];
  return (
    <article className="grid overflow-hidden rounded-xl border border-line sm:grid-cols-[180px_1fr]">
      <PropertyImage
        image={listing.images[0]}
        alt={listing.name}
        sizes="(min-width: 640px) 180px, 100vw"
        className="h-36 sm:h-full"
      />
      <div className="flex min-w-0 flex-col gap-1 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-semibold">{listing.name}</h2>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="text-muted">
          {propertyTypeLabels[listing.type]}, {formatAddress(listing.address)}
        </p>
        <p>
          Chủ chỗ nghỉ: {listing.supplierName}. {listing.images.length} ảnh, {listing.roomTypeCount} loại phòng
        </p>
        {listing.submittedAt ? (
          <p className="text-sm text-muted">Gửi duyệt lúc {formatDateTime(listing.submittedAt)}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <PriceFrom amount={listing.priceFrom} />
          <LinkButton href={`/admin/listings/${listing.id}`} variant="secondary">
            <span>
              {listing.status === "PENDING_REVIEW" ? "Xem và duyệt" : "Xem chi tiết"}
              <span className="sr-only"> {listing.name}</span>
            </span>
          </LinkButton>
        </div>
      </div>
    </article>
  );
}
