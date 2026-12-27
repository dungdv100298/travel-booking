import type { Metadata } from "next";
import { BookingList, BookingTabs } from "@/components/booking/booking-list";
import { bookingTabs } from "@/components/booking/booking-tabs";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { first } from "@/lib/stay";
import { requireSession } from "@/server/guard";

export const metadata: Metadata = { title: "Đặt phòng của tôi", robots: { index: false } };

export default async function BookingsPage({ searchParams }: PageProps<"/account/bookings">) {
  await requireSession();
  const slug = first((await searchParams).tab);
  const { group } = bookingTabs.find((tab) => tab.slug === slug) ?? bookingTabs[0]!;

  return (
    <>
      <SiteHeader />
      <main id="noi-dung" className="mx-auto w-full max-w-5xl px-4 py-8">
        <h1 className="mb-4 page-title">Đặt phòng của tôi</h1>
        <BookingTabs current={group} />
        <div className="py-6">
          <BookingList key={group} group={group} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
