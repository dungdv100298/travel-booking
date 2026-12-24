"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useApi } from "@/components/session/providers";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { errorMessage, isApiError, unwrap } from "@/lib/api/error";
import type { ManagedProperty } from "@/lib/api/types";
import { propertyKey } from "./use-property";

/** Danh sách này chỉ để hướng dẫn; server mới quyết định đủ điều kiện hay chưa. */
function requirements(property: ManagedProperty) {
  return [
    { label: `Ít nhất 5 ảnh (đang có ${property.images.length})`, done: property.images.length >= 5 },
    { label: "Mô tả từ 100 ký tự", done: property.description.trim().length >= 100 },
    { label: "Có tọa độ", done: property.latitude !== null && property.longitude !== null },
    { label: "Có loại phòng đang bán", done: property.roomTypes.some((room) => room.active) },
  ];
}

export function SubmitReview({ property }: { property: ManagedProperty }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const submit = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/supplier/properties/{propertyId}/submit", { params: { path: { propertyId: property.id } } }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(propertyKey(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: ["supplier-properties"] });
    },
    onError: (error) => {
      if (isApiError(error, "INVALID_STATUS")) {
        void queryClient.invalidateQueries({ queryKey: propertyKey(property.id) });
      }
    },
  });

  if (property.status === "PENDING_REVIEW") {
    return <Alert tone="warning">Chỗ nghỉ đang chờ nhân viên TravelBook duyệt.</Alert>;
  }
  if (property.status === "APPROVED") return null;

  const items = requirements(property);

  return (
    <section aria-labelledby="gui-duyet" className="flex flex-col gap-3 rounded-xl border border-line p-4">
      <h2 id="gui-duyet" className="text-lg font-bold">
        Gửi duyệt
      </h2>
      {property.status === "REJECTED" ? (
        <Alert tone="error" title="Lần duyệt trước bị từ chối">
          {property.rejectionReason}
        </Alert>
      ) : null}
      <ul className="grid gap-1 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-2">
            {item.done ? (
              <Check aria-hidden className="size-4 text-green-800" />
            ) : (
              <X aria-hidden className="size-4 text-red-700" />
            )}
            <span>
              {item.label}
              <span className="sr-only">{item.done ? ": đã đạt" : ": còn thiếu"}</span>
            </span>
          </li>
        ))}
      </ul>
      {submit.isError ? (
        <Alert tone="error" title="Chưa gửi duyệt được">
          <SaveError error={submit.error} />
        </Alert>
      ) : null}
      <Button
        className="self-start"
        disabled={items.some((item) => !item.done)}
        pending={submit.isPending}
        pendingLabel="Đang gửi…"
        onClick={() => submit.mutate()}
      >
        Gửi duyệt
      </Button>
    </section>
  );
}

/** Backend liệt kê từng điều kiện còn thiếu; có mục không ứng với ô nào trong form (loại phòng, tọa độ). */
export function SaveError({ error }: { error: Error }) {
  const missing = isApiError(error, "PROPERTY_INCOMPLETE") ? (error.problem.errors ?? []) : [];
  if (missing.length === 0) return errorMessage(error);
  return (
    <ul className="list-disc pl-5">
      {missing.map(({ field, message }) => (
        <li key={field}>{message}</li>
      ))}
    </ul>
  );
}
