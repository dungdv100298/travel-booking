"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useApi } from "@/components/session/providers";
import { MediaRow, cardListClass } from "@/components/property/media-row";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Badge, EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { Tabs } from "@/components/ui/tabs";
import { unwrap } from "@/lib/api/error";
import type { BookingGroup, BookingSummary } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import { bookingStatusLabels, guestsLabel } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { bookingTabs } from "./booking-tabs";

export function BookingTabs({ current }: { current: BookingGroup }) {
  return (
    <Tabs
      label="Lọc đặt phòng"
      tabs={bookingTabs.map((tab) => ({
        href: `/account/bookings?tab=${tab.slug}`,
        label: tab.label,
        current: tab.group === current,
      }))}
    />
  );
}

export function BookingList({ group }: { group: BookingGroup }) {
  const api = useApi();
  const query = useInfiniteQuery({
    queryKey: ["bookings", group],
    queryFn: ({ pageParam, signal }) =>
      unwrap(api.GET("/api/v1/bookings", { params: { query: { group, cursor: pageParam ?? undefined } }, signal })),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    refetchOnWindowFocus: "always",
  });

  if (query.isPending) {
    return (
      <Loading label="Đang tải đặt phòng…">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      </Loading>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const bookings = query.data.pages.flatMap((page) => page.items);
  if (bookings.length === 0) {
    return (
      <EmptyState
        title={bookingTabs.find((tab) => tab.group === group)!.empty}
        action={<LinkButton href="/">Tìm chỗ nghỉ</LinkButton>}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className={cardListClass}>
        {bookings.map((booking) => (
          <li key={booking.id}>
            <BookingCard booking={booking} />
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

function BookingCard({ booking }: { booking: BookingSummary }) {
  const status = bookingStatusLabels[booking.status];
  return (
    <MediaRow
      image={booking.property.imageUrl}
      title={booking.property.name}
      badge={<Badge tone={status.tone}>{status.label}</Badge>}
    >
        <p>
          {booking.roomType.name}, {booking.rooms} phòng, {guestsLabel(booking.adults, booking.children)}
        </p>
        <p>
          {formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}, {booking.nights} đêm
        </p>
        <p className="text-sm text-muted tabular-nums">{booking.code}</p>
        {booking.status === "PENDING" && booking.expiresAt ? (
          <p className="text-sm font-medium text-amber-900">Giữ chỗ tới {formatDateTime(booking.expiresAt)}, chưa thanh toán</p>
        ) : null}
        <div className="mt-auto flex flex-wrap items-center pt-2 justify-between gap-3">
          <strong className="text-xl font-semibold text-brand-600 tabular-nums">{formatMoney(booking.totalAmount)}</strong>
          <LinkButton href={`/account/bookings/${booking.id}`} variant="secondary" aria-label={`Xem chi tiết ${booking.code}`}>
            Xem chi tiết
          </LinkButton>
        </div>
    </MediaRow>
  );
}
