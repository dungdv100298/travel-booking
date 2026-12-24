"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { Badge, Loading, Skeleton } from "@/components/ui/feedback";
import type { ManagedProperty } from "@/lib/api/types";
import { propertyStatusLabels } from "@/lib/labels";
import { PropertyForm } from "./property-form";
import { PricingCalendar } from "./pricing-calendar";
import { RoomTypes } from "./room-types";
import { SubmitReview } from "./submit-review";
import { useMyProperty } from "./use-property";

type Tab = "info" | "rooms" | "calendar";

const tabs: { id: Tab; label: string; path: string }[] = [
  { id: "info", label: "Thông tin", path: "" },
  { id: "rooms", label: "Loại phòng", path: "/rooms" },
  { id: "calendar", label: "Lịch giá", path: "/calendar" },
];

type Props = { propertyId: number; tab: Tab; roomTypeId?: number; today: string };

export function PropertyWorkspace({ propertyId, tab, roomTypeId, today }: Props) {
  const query = useMyProperty(propertyId);
  const [savedVersion, setSavedVersion] = useState<number>();

  if (query.isPending) {
    return (
      <Loading label="Đang tải chỗ nghỉ…">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-64" />
        </div>
      </Loading>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const property = query.data;
  return (
    <div className="flex flex-col gap-6">
      <WorkspaceHeader property={property} tab={tab} />
      {tab !== "calendar" ? <SubmitReview property={property} /> : null}
      {/* key theo version: tải bản mới thì form lấy lại giá trị từ server. */}
      {tab === "info" ? (
        <PropertyForm
          key={property.version}
          property={property}
          justSaved={savedVersion === property.version}
          onSaved={setSavedVersion}
        />
      ) : null}
      {tab === "rooms" ? <RoomTypes property={property} /> : null}
      {tab === "calendar" ? <PricingCalendar property={property} initialRoomTypeId={roomTypeId} today={today} /> : null}
    </div>
  );
}

function WorkspaceHeader({ property, tab }: { property: ManagedProperty; tab: Tab }): ReactNode {
  const status = propertyStatusLabels[property.status];
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{property.name}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <nav aria-label="Quản lý chỗ nghỉ" className="flex overflow-x-auto border-b border-line">
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={`/supplier/properties/${property.id}${item.path}`}
            aria-current={item.id === tab ? "page" : undefined}
            className={clsx(
              "flex min-h-11 shrink-0 items-center border-b-2 px-4 font-semibold",
              item.id === tab ? "border-brand-600 text-brand-700" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
