import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingSummaryCard } from "@/components/booking/booking-summary";
import { CheckoutSteps } from "@/components/booking/checkout-steps";
import { HoldPanel } from "@/components/booking/hold-panel";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { SiteHeader } from "@/components/site/site-header";
import { getMyBooking } from "@/server/bookings";
import { currentPath, requireSession } from "@/server/guard";

export const metadata: Metadata = { title: "Thanh toán", robots: { index: false } };

export default async function HoldPage({ params }: PageProps<"/checkout/[bookingId]">) {
  const session = await requireSession();
  const booking = await getMyBooking(session, (await params).bookingId);
  if (!booking) notFound();

  return (
    <>
      <SiteHeader returnTo={await currentPath()} />
      <main id="noi-dung" className="mx-auto w-full max-w-5xl px-4 py-6">
        <h1 className="mb-4 text-2xl font-bold">Đặt phòng tại {booking.property.name}</h1>
        <CheckoutSteps current={1} />
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
          <HoldPanel initial={booking} />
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
