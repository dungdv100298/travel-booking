import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingSummaryCard } from "@/components/booking/booking-summary";
import { CheckoutForm } from "@/components/booking/checkout-form";
import { CheckoutSteps } from "@/components/booking/checkout-steps";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { SiteHeader } from "@/components/site/site-header";
import { LinkButton } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { cancellationPolicies, formatAddress } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { first, parseStay, stayParams } from "@/lib/stay";
import { getAvailability, getFreshProperty } from "@/server/catalog";
import { currentPath, requireSession } from "@/server/guard";

export const metadata: Metadata = { title: "Thông tin khách", robots: { index: false } };

/** Không cache: giá và phòng còn được hỏi lại từ server mỗi lần mở trang. */
export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const session = await requireSession();
  const params = await searchParams;
  const slug = first(params.property);
  const roomTypeId = Number(first(params.roomType));
  const { occupancy, dates, datesError } = parseStay(params);
  if (!slug || !Number.isInteger(roomTypeId)) notFound();

  const property = await getFreshProperty(slug);
  const room = property?.roomTypes.find((item) => item.id === roomTypeId);
  if (!property || !room) notFound();

  const backHref = `/property/${property.slug}?${stayParams(occupancy, dates)}#phong`;
  const stay = dates ? { ...occupancy, ...dates } : null;
  const offer = stay
    ? (await getAvailability([property.id], stay)).get(property.id)?.roomTypes.find((item) => item.roomTypeId === room.id)
    : undefined;

  return (
    <>
      <SiteHeader returnTo={await currentPath()} />
      <main id="noi-dung" className="mx-auto w-full max-w-5xl px-4 py-6">
        <Link href={backHref} className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
          Quay lại chọn phòng
        </Link>
        <h1 className="mb-4 text-2xl font-bold">Đặt phòng tại {property.name}</h1>

        {!stay ? (
          <EmptyState title="Chưa chọn ngày ở" action={<LinkButton href={backHref}>Chọn ngày</LinkButton>}>
            {datesError ?? "Hãy chọn ngày nhận và trả phòng trước khi đặt."}
          </EmptyState>
        ) : !offer?.bookable || !offer.price ? (
          <EmptyState title="Phòng này đã hết" action={<LinkButton href={backHref}>Chọn phòng hoặc ngày khác</LinkButton>}>
            {room.name} không còn đủ phòng cho ngày và số khách bạn chọn.
          </EmptyState>
        ) : (
          <>
            <CheckoutSteps current={0} />
            <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
              <div className="lg:order-2">
                <BookingSummaryCard
                  propertyName={property.name}
                  address={formatAddress(property.address)}
                  image={property.images[0]?.url ?? null}
                  roomName={room.name}
                  stay={stay}
                  checkInTime={property.checkInTime}
                  checkOutTime={property.checkOutTime}
                >
                  <PriceBreakdown price={offer.price} rooms={stay.rooms} />
                  <p className="mt-3 text-sm text-muted">
                    Chính sách hủy: {cancellationPolicies[property.cancellationPolicy].label}
                  </p>
                </BookingSummaryCard>
              </div>
              <div className="lg:order-1">
                {can(session.user.permissions, "booking:create") ? (
                  <CheckoutForm
                    key={`${room.id}?${stayParams(occupancy, dates)}`}
                    property={{
                      id: property.id,
                      slug: property.slug,
                      name: property.name,
                      roomTypes: property.roomTypes.map(({ id, name }) => ({ id, name })),
                    }}
                    roomTypeId={room.id}
                    stay={stay}
                    totalAmount={offer.price.totalAmount}
                    defaults={{ fullName: session.user.name, email: session.user.email ?? "" }}
                  />
                ) : (
                  <Alert tone="warning" title="Tài khoản này không đặt phòng được">
                    Hãy đăng nhập bằng tài khoản khách hàng để đặt phòng.
                  </Alert>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
