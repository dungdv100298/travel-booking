import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingReview } from "@/components/admin/listing-review";
import { parseId } from "@/lib/ids";

export default async function ListingPage({ params }: PageProps<"/admin/listings/[propertyId]">) {
  const propertyId = parseId((await params).propertyId);
  if (propertyId === null) notFound();
  return (
    <>
      <Link href="/admin/listings" className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
        Hàng đợi duyệt
      </Link>
      <ListingReview propertyId={propertyId} />
    </>
  );
}
