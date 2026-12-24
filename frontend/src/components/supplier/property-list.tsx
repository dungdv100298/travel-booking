"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { PropertyImage } from "@/components/property/property-image";
import { useApi } from "@/components/session/providers";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Badge, EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { unwrap } from "@/lib/api/error";
import type { ManagedPropertySummary } from "@/lib/api/types";
import { formatAddress, propertyStatusLabels, propertyTypeLabels } from "@/lib/labels";

export function PropertyList() {
  const api = useApi();
  const query = useInfiniteQuery({
    queryKey: ["supplier-properties"],
    queryFn: ({ pageParam, signal }) =>
      unwrap(api.GET("/api/v1/supplier/properties", { params: { query: { cursor: pageParam ?? undefined } }, signal })),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });

  if (query.isPending) {
    return (
      <Loading label="Đang tải danh sách chỗ nghỉ…">
        <Skeleton className="h-40" />
      </Loading>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const properties = query.data.pages.flatMap((page) => page.items);
  if (properties.length === 0) {
    return (
      <EmptyState
        title="Bạn chưa có chỗ nghỉ nào"
        action={<LinkButton href="/supplier/properties/new">Thêm chỗ nghỉ đầu tiên</LinkButton>}
      >
        Tạo chỗ nghỉ, thêm loại phòng, rồi gửi duyệt để bắt đầu nhận khách.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {properties.map((property) => (
          <li key={property.id}>
            <PropertyRow property={property} />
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

function PropertyRow({ property }: { property: ManagedPropertySummary }) {
  const status = propertyStatusLabels[property.status];
  const base = `/supplier/properties/${property.id}`;
  return (
    <article className="grid overflow-hidden rounded-xl border border-line sm:grid-cols-[180px_1fr]">
      <PropertyImage
        image={property.images[0]}
        alt={property.name}
        sizes="(min-width: 640px) 180px, 100vw"
        className="h-36 sm:h-full"
      />
      <div className="flex min-w-0 flex-col gap-1 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-semibold">{property.name}</h2>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="text-muted">
          {propertyTypeLabels[property.type]}, {formatAddress(property.address)}
        </p>
        <p>{property.roomTypeCount} loại phòng</p>
        {property.status === "REJECTED" && property.rejectionReason ? (
          <p className="text-red-800">Lý do từ chối: {property.rejectionReason}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-2">
          <LinkButton href={base} variant="secondary" aria-label={`Chỉnh sửa ${property.name}`}>
            Chỉnh sửa
          </LinkButton>
          <LinkButton href={`${base}/rooms`} variant="ghost" aria-label={`Loại phòng của ${property.name}`}>
            Loại phòng
          </LinkButton>
          <LinkButton href={`${base}/calendar`} variant="ghost" aria-label={`Lịch giá của ${property.name}`}>
            Lịch giá
          </LinkButton>
        </div>
      </div>
    </article>
  );
}
