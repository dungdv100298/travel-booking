"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import clsx from "clsx";
import Link from "next/link";
import { useApi } from "@/components/session/providers";
import { PropertyImage } from "@/components/property/property-image";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Badge, EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { unwrap } from "@/lib/api/error";
import type { BookingGroup, BookingSummary } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import { bookingStatusLabels, guestsLabel } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { bookingTabs } from "./booking-tabs";

export function BookingTabs({ current }: { current: BookingGroup }) {
  return (
    <nav aria-label="Lọc đặt phòng" className="flex overflow-x-auto border-b border-line">
      {bookingTabs.map((tab) => (
        <Link
          key={tab.group}
          href={`/account/bookings?tab=${tab.slug}`}
          aria-current={tab.group === current ? "page" : undefined}
          className={clsx(
            "flex min-h-11 shrink-0 items-center border-b-2 px-4 font-semibold",
            tab.group === current ? "border-brand-600 text-brand-700" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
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
      <ul className="flex flex-col gap-4">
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
    <article className="grid overflow-hidden rounded-xl border border-line sm:grid-cols-[200px_1fr]">
      <PropertyImage
        image={booking.property.imageUrl}
        alt={booking.property.name}
        sizes="(min-width: 640px) 200px, 100vw"
        className="h-36 sm:h-full"
      />
      <div className="flex min-w-0 flex-col gap-1 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-semibold">{booking.property.name}</h2>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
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
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <strong className="text-lg">{formatMoney(booking.totalAmount)}</strong>
          <LinkButton href={`/account/bookings/${booking.id}`} variant="secondary" aria-label={`Xem chi tiết ${booking.code}`}>
            Xem chi tiết
          </LinkButton>
        </div>
      </div>
    </article>
  );
}
