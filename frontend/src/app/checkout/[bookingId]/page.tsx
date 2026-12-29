import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingSummaryCard } from "@/components/booking/booking-summary";
import { CheckoutProgress } from "@/components/booking/checkout-progress";
import { HoldPanel } from "@/components/booking/hold-panel";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { SiteHeader } from "@/components/site/site-header";
import { first } from "@/lib/stay";
import { getMyBooking } from "@/server/bookings";
import { currentPath, requireSession } from "@/server/guard";

export const metadata: Metadata = { title: "Thanh toán", robots: { index: false } };

export default async function HoldPage({ params, searchParams }: PageProps<"/checkout/[bookingId]">) {
  const session = await requireSession();
  const booking = await getMyBooking(session, (await params).bookingId);
  if (!booking) notFound();
  // Cổng thanh toán đưa khách về đây. Kết quả thật lấy từ server, không tin query string.
  const returned = first((await searchParams).payment) === "return";

  return (
    <>
      <SiteHeader returnTo={await currentPath()} />
      <main id="noi-dung" className="mx-auto w-full max-w-5xl px-4 py-8">
        <h1 className="page-title mb-5">Hoàn tất đặt phòng</h1>
        <CheckoutProgress initial={booking} />
        <div className="mt-7 grid gap-5 lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-7">
          <HoldPanel initial={booking} returned={returned} />
          <BookingSummaryCard
            propertyName={booking.property.name}
            address={booking.property.address}
            image={booking.property.imageUrl}
            roomName={booking.roomType.name}
            stay={booking}
            checkInTime={booking.property.checkInTime}
            checkOutTime={booking.property.checkOutTime}
          >
            <PriceBreakdown price={booking.price} rooms={booking.rooms} />
          </BookingSummaryCard>
        </div>
      </main>
    </>
  );
}
