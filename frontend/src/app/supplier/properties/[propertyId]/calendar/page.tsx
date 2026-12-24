import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PropertyWorkspace } from "@/components/supplier/property-workspace";
import { todayInVietnam } from "@/lib/dates";
import { parseId } from "@/lib/ids";
import { first } from "@/lib/stay";

export default async function Page({ params, searchParams }: PageProps<"/supplier/properties/[propertyId]/calendar">) {
  await connection();
  const propertyId = parseId((await params).propertyId);
  if (propertyId === null) notFound();
  const roomTypeId = parseId(first((await searchParams).roomType)) ?? undefined;
  return (
    <>
      <Link
        href="/supplier/properties"
        className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
      >
        Danh sách chỗ nghỉ
      </Link>
      <PropertyWorkspace propertyId={propertyId} tab="calendar" roomTypeId={roomTypeId} today={todayInVietnam()} />
    </>
  );
}
