import { ListingQueue, QueueTabs } from "@/components/admin/listing-queue";
import { queueTabs } from "@/components/admin/queue-tabs";
import { first } from "@/lib/stay";

export default async function ListingsPage({ searchParams }: PageProps<"/admin/listings">) {
  const slug = first((await searchParams).tab);
  const { status } = queueTabs.find((tab) => tab.slug === slug) ?? queueTabs[0]!;
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Duyệt chỗ nghỉ</h1>
      <QueueTabs current={status} />
      <div className="py-6">
        <ListingQueue key={status} status={status} />
      </div>
    </>
  );
}
