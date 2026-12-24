"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AmenityList, TypeAndStars, confirmationLabel } from "@/components/property/facts";
import { Gallery } from "@/components/property/gallery";
import { useApi } from "@/components/session/providers";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Alert, Badge, Loading, Skeleton } from "@/components/ui/feedback";
import { TextArea } from "@/components/ui/field";
import { errorMessage, isApiError, unwrap } from "@/lib/api/error";
import type { ManagedProperty } from "@/lib/api/types";
import { formatDateTime } from "@/lib/dates";
import { cancellationPolicies, formatAddress, guestsLabel, propertyStatusLabels } from "@/lib/labels";
import { formatMoney } from "@/lib/money";

const listingKey = (id: number) => ["admin-listing", id] as const;
const MIN_REASON = 10;

export function ListingReview({ propertyId }: { propertyId: number }) {
  const api = useApi();
  const query = useQuery({
    queryKey: listingKey(propertyId),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/api/v1/admin/properties/{propertyId}", { params: { path: { propertyId } }, signal })),
  });

  if (query.isPending) {
    return (
      <Loading label="Đang tải hồ sơ…">
        <Skeleton className="h-96" />
      </Loading>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <Review listing={query.data} />;
}

function Review({ listing }: { listing: ManagedProperty }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const status = propertyStatusLabels[listing.status];
  const path = { propertyId: listing.id };

  const decide = useMutation({
    mutationFn: (reason: string | null) =>
      reason === null
        ? unwrap(
            api.POST("/api/v1/admin/properties/{propertyId}/approve", {
              params: { path },
              body: { version: listing.version },
            }),
          )
        : unwrap(
            api.POST("/api/v1/admin/properties/{propertyId}/reject", {
              params: { path },
              body: { version: listing.version, reason },
            }),
          ),
    onSuccess: (updated) => {
      queryClient.setQueryData(listingKey(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: ["admin-listings"] });
      setRejecting(false);
    },
  });

  // Người khác đã xử lý, hoặc supplier vừa sửa: phải xem lại bản mới trước khi quyết định.
  const outdated = isApiError(decide.error, "INVALID_STATUS") || isApiError(decide.error, "VERSION_CONFLICT");
  const policy = cancellationPolicies[listing.cancellationPolicy];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{listing.name}</h1>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <TypeAndStars type={listing.type} starRating={listing.starRating} />
        <p className="text-muted">{formatAddress(listing.address)}</p>
        <p>
          Chủ chỗ nghỉ: {listing.supplierName}
          {listing.submittedAt ? `, gửi duyệt lúc ${formatDateTime(listing.submittedAt)}` : ""}
        </p>
      </div>

      {listing.status === "REJECTED" ? (
        <Alert tone="error" title="Đã từ chối">
          {listing.rejectionReason}
        </Alert>
      ) : null}
      {decide.isSuccess && listing.status === "APPROVED" ? (
        <Alert tone="success">Đã duyệt. Chỗ nghỉ được hiển thị trên trang tìm kiếm.</Alert>
      ) : null}

      <Gallery images={listing.images} name={listing.name} />

      <Block title="Mô tả">
        <p className="mb-2 font-medium">{listing.shortDescription}</p>
        <p className="max-w-prose whitespace-pre-line">{listing.description}</p>
      </Block>

      <Block title={`Loại phòng (${listing.roomTypes.length})`}>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {listing.roomTypes.map((room) => (
            <li key={room.id} className="flex flex-wrap justify-between gap-2 p-4">
              <span>
                <span className="font-semibold">{room.name}</span>
                <span className="block text-sm text-muted">
                  {room.bedType}, {guestsLabel(room.maxAdults, room.maxChildren)}, {room.totalRooms} phòng
                  {room.active ? "" : ", ngừng bán"}
                </span>
              </span>
              <span className="font-semibold">{formatMoney(room.basePrice)}/đêm</span>
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Tiện nghi và chính sách">
        <AmenityList
          amenities={[...listing.amenities, ...listing.customAmenities.map((name) => ({ code: `custom-${name}`, name }))]}
        />
        <ul className="mt-3 list-disc pl-5">
          <li>
            Nhận phòng từ {listing.checkInTime}, trả phòng trước {listing.checkOutTime}
          </li>
          <li>Chính sách hủy: {policy.label}</li>
          <li>{confirmationLabel(listing.confirmationMode)}</li>
          <li>
            Tọa độ: {listing.latitude ?? "chưa có"}, {listing.longitude ?? "chưa có"}
          </li>
          {listing.houseRules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </Block>

      {decide.isError && !(rejecting && !outdated) ? (
        <Alert
          tone={outdated ? "warning" : "error"}
          title={outdated ? "Hồ sơ này vừa thay đổi" : "Chưa ghi nhận được quyết định"}
        >
          <p>
            {outdated
              ? "Chủ chỗ nghỉ vừa sửa hoặc nhân viên khác đã xử lý. Tải lại để xem bản mới trước khi quyết định."
              : errorMessage(decide.error)}
          </p>
          {outdated ? (
            <Button
              variant="secondary"
              className="mt-2 w-fit"
              onClick={() => {
                decide.reset();
                void queryClient.invalidateQueries({ queryKey: listingKey(listing.id) });
              }}
            >
              Tải bản mới
            </Button>
          ) : null}
        </Alert>
      ) : null}

      {listing.status === "PENDING_REVIEW" ? (
        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row">
          <Button
            onClick={() => decide.mutate(null)}
            pending={decide.isPending && !rejecting}
            disabled={decide.isPending || outdated}
          >
            Duyệt chỗ nghỉ
          </Button>
          <Button variant="danger" onClick={() => setRejecting(true)} disabled={decide.isPending || outdated}>
            Từ chối
          </Button>
        </div>
      ) : null}
      {rejecting && !outdated ? (
        <RejectDialog
          name={listing.name}
          pending={decide.isPending}
          failure={decide.isError ? errorMessage(decide.error) : null}
          onClose={() => {
            setRejecting(false);
            decide.reset();
          }}
          onReject={(reason) => decide.mutate(reason)}
        />
      ) : null}
    </div>
  );
}

type RejectDialogProps = {
  name: string;
  pending: boolean;
  failure: string | null;
  onClose: () => void;
  onReject: (reason: string) => void;
};

function RejectDialog({ name, pending, failure, onClose, onReject }: RejectDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  return (
    <Dialog title={`Từ chối ${name}`} onClose={onClose} dismissible={!pending}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim().length < MIN_REASON) {
            setError(`Nhập lý do từ ${MIN_REASON} ký tự để chủ chỗ nghỉ biết cần sửa gì.`);
            return;
          }
          onReject(reason.trim());
        }}
      >
        <TextArea
          label="Lý do từ chối"
          required
          hint="Chủ chỗ nghỉ sẽ thấy nội dung này."
          maxLength={1000}
          value={reason}
          error={error}
          onChange={(event) => setReason(event.target.value)}
        />
        {failure ? <Alert tone="error">{failure}</Alert> : null}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Quay lại
          </Button>
          <Button type="submit" variant="danger" pending={pending} pendingLabel="Đang gửi…">
            Xác nhận từ chối
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
