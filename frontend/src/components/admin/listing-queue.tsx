"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { PriceFrom } from "@/components/property/property-card";
import { MediaRow, cardListClass } from "@/components/property/media-row";
import { useApi } from "@/components/session/providers";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Badge, EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { Tabs } from "@/components/ui/tabs";
import { unwrap } from "@/lib/api/error";
import type { ManagedPropertySummary, PropertyStatus } from "@/lib/api/types";
import { formatDateTime } from "@/lib/dates";
import { formatAddress, propertyStatusLabels, propertyTypeLabels } from "@/lib/labels";
import { queueTabs } from "./queue-tabs";

export function QueueTabs({ current }: { current: PropertyStatus }) {
  return (
    <Tabs
      label="Lọc theo trạng thái"
      tabs={queueTabs.map((tab) => ({
        href: `/admin/listings?tab=${tab.slug}`,
        label: tab.label,
        current: tab.status === current,
      }))}
    />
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
      <ul className={cardListClass}>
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
    <MediaRow
      image={listing.images[0]}
      title={listing.name}
      badge={<Badge tone={status.tone}>{status.label}</Badge>}
    >
        <p className="text-muted">
          {propertyTypeLabels[listing.type]}, {formatAddress(listing.address)}
        </p>
        <p>
          Chủ chỗ nghỉ: {listing.supplierName}. {listing.images.length} ảnh, {listing.roomTypeCount} loại phòng
        </p>
        {listing.submittedAt ? (
          <p className="text-sm text-muted">Gửi duyệt lúc {formatDateTime(listing.submittedAt)}</p>
        ) : null}
        <div className="mt-auto flex pt-2 flex-wrap items-center justify-between gap-3">
          <PriceFrom amount={listing.priceFrom} />
          <LinkButton href={`/admin/listings/${listing.id}`} variant="secondary">
            <span>
              {listing.status === "PENDING_REVIEW" ? "Xem và duyệt" : "Xem chi tiết"}
              <span className="sr-only"> {listing.name}</span>
            </span>
          </LinkButton>
        </div>
    </MediaRow>
  );
}
