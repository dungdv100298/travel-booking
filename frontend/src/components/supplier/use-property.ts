"use client";

import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/components/session/providers";
import { unwrap } from "@/lib/api/error";

export const propertyKey = (id: number) => ["supplier-property", id] as const;

export function useMyProperty(propertyId: number) {
  const api = useApi();
  return useQuery({
    queryKey: propertyKey(propertyId),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/api/v1/supplier/properties/{propertyId}", { params: { path: { propertyId } }, signal })),
    // Đang sửa form mà dữ liệu tự làm mới sẽ xóa nội dung vừa nhập.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
