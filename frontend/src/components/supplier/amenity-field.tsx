"use client";

import { useQuery } from "@tanstack/react-query";
import { useFormContext } from "react-hook-form";
import { useApi } from "@/components/session/providers";
import { Alert, Skeleton } from "@/components/ui/feedback";
import { Checkbox } from "@/components/ui/field";
import { unwrap } from "@/lib/api/error";

export function AmenityField({ legend }: { legend: string }) {
  const api = useApi();
  const { register } = useFormContext<{ amenities: string[] }>();
  const { data, isPending, isError } = useQuery({
    queryKey: ["amenities"],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/amenities", { signal })),
    staleTime: 5 * 60_000,
  });

  return (
    <fieldset>
      <legend className="mb-1 font-medium">{legend}</legend>
      {isPending ? <Skeleton className="h-24" /> : null}
      {isError ? <Alert tone="error">Chưa tải được danh mục tiện nghi. Hãy tải lại trang.</Alert> : null}
      <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.map((amenity) => (
          <Checkbox key={amenity.code} value={amenity.code} label={amenity.name} {...register("amenities")} />
        ))}
      </div>
    </fieldset>
  );
}
