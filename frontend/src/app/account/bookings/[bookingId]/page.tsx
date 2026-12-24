import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingDetail } from "@/components/booking/booking-detail";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { formatDateWithWeekday } from "@/lib/dates";
import { guestsLabel } from "@/lib/labels";
import { getMyBooking } from "@/server/bookings";
import { currentPath, requireSession } from "@/server/guard";

export const metadata: Metadata = { title: "Chi tiết đặt phòng", robots: { index: false } };

export default async function BookingPage({ params }: PageProps<"/account/bookings/[bookingId]">) {
  const session = await requireSession();
  const booking = await getMyBooking(session, (await params).bookingId);
  if (!booking) notFound();
  const { property } = booking;

  return (
    <>
      <SiteHeader returnTo={await currentPath()} />
      <main id="noi-dung" className="mx-auto w-full max-w-3xl px-4 py-6">
        <Link
          href="/account/bookings"
          className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
        >
          Đặt phòng của tôi
        </Link>
        <section aria-label="Kỳ lưu trú" className="mb-6 rounded-xl border border-line p-4">
          <h2 className="text-lg font-bold">{property.name}</h2>
          <p className="text-muted">{property.address}</p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted">Nhận phòng</dt>
              <dd className="font-semibold">
                {formatDateWithWeekday(booking.checkIn)}, từ {property.checkInTime}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Trả phòng</dt>
              <dd className="font-semibold">
                {formatDateWithWeekday(booking.checkOut)}, trước {property.checkOutTime}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted">Phòng và khách</dt>
              <dd className="font-semibold">
                {booking.roomType.name}, {booking.rooms} phòng, {booking.nights} đêm,{" "}
                {guestsLabel(booking.adults, booking.children)}
              </dd>
            </div>
          </dl>
        </section>
        <BookingDetail initial={booking} />
      </main>
      <SiteFooter />
    </>
  );
}
