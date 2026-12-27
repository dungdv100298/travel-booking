"use client";

import { useState, type ReactNode } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { Badge, Loading, Skeleton } from "@/components/ui/feedback";
import { Tabs } from "@/components/ui/tabs";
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
    <div className="flex flex-col gap-5">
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
        <h1 className="page-title">{property.name}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <Tabs
        label="Quản lý chỗ nghỉ"
        tabs={tabs.map((item) => ({
          href: `/supplier/properties/${property.id}${item.path}`,
          label: item.label,
          current: item.id === tab,
        }))}
      />
    </div>
  );
}
