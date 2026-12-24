import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PropertyWorkspace } from "@/components/supplier/property-workspace";
import { todayInVietnam } from "@/lib/dates";
import { parseId } from "@/lib/ids";

export default async function Page({ params }: PageProps<"/supplier/properties/[propertyId]/rooms">) {
  await connection();
  const propertyId = parseId((await params).propertyId);
  if (propertyId === null) notFound();
  return (
    <>
      <Link
        href="/supplier/properties"
        className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
      >
        Danh sách chỗ nghỉ
      </Link>
      <PropertyWorkspace propertyId={propertyId} tab="rooms" today={todayInVietnam()} />
    </>
  );
}
