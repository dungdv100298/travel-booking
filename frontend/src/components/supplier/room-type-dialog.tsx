"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormProvider, useForm, type FieldPath } from "react-hook-form";
import { z } from "zod";
import { useApi } from "@/components/session/providers";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, TextArea, TextField } from "@/components/ui/field";
import { ApiError, errorMessage, isApiError, unwrap } from "@/lib/api/error";
import type { ManagedRoomType, RoomTypeInput } from "@/lib/api/types";
import { integerField, optionalIntegerField } from "@/lib/form-numbers";
import { AmenityField } from "./amenity-field";
import { ImageListField } from "./image-list-field";
import { formFieldOf, imagesSchema } from "./property-schema";
import { propertyKey } from "./use-property";

const schema = z.object({
  name: z.string().trim().min(1, "Nhập tên loại phòng.").max(200),
  description: z.string().trim().max(5000, "Mô tả tối đa 5.000 ký tự."),
  bedType: z.string().trim().min(1, "Nhập loại giường, ví dụ: 1 giường King.").max(100),
  areaSqm: optionalIntegerField(1, 10_000),
  maxAdults: integerField(1, 50),
  maxChildren: integerField(0, 50),
  totalRooms: integerField(1, 10_000),
  basePrice: integerField(1000, 1_000_000_000),
  amenities: z.array(z.string()),
  images: imagesSchema,
  active: z.boolean(),
});

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

function defaults(room?: ManagedRoomType): FormInput {
  return {
    name: room?.name ?? "",
    description: room?.description ?? "",
    bedType: room?.bedType ?? "",
    areaSqm: room?.areaSqm ? String(room.areaSqm) : "",
    maxAdults: String(room?.maxAdults ?? 2),
    maxChildren: String(room?.maxChildren ?? 0),
    totalRooms: String(room?.totalRooms ?? 1),
    basePrice: room ? String(room.basePrice) : "",
    amenities: room?.amenities.map(({ code }) => code) ?? [],
    images: room?.images.map(({ url, caption }) => ({ url, caption: caption ?? "" })) ?? [],
    active: room?.active ?? true,
  };
}

type Props = { propertyId: number; room?: ManagedRoomType; onClose: () => void };

export function RoomTypeDialog({ propertyId, room, onClose }: Props) {
  const api = useApi();
  const queryClient = useQueryClient();
  const form = useForm<FormInput, unknown, FormOutput>({ resolver: zodResolver(schema), defaultValues: defaults(room) });
  const { register, handleSubmit, setError, formState } = form;
  const { errors } = formState;

  const save = useMutation({
    mutationFn: ({ images, ...values }: FormOutput) => {
      const body: RoomTypeInput = {
        ...values,
        images: images.map(({ url, caption }) => ({ url, caption: caption || null })),
      };
      return room
        ? unwrap(
            api.PUT("/api/v1/supplier/properties/{propertyId}/room-types/{roomTypeId}", {
              params: { path: { propertyId, roomTypeId: room.id } },
              body: { ...body, version: room.version },
            }),
          )
        : unwrap(
            api.POST("/api/v1/supplier/properties/{propertyId}/room-types", { params: { path: { propertyId } }, body }),
          );
    },
    onSuccess: async () => {
      // Property có version riêng nên đọc lại cả property thay vì tự ghép.
      await queryClient.invalidateQueries({ queryKey: propertyKey(propertyId) });
      void queryClient.invalidateQueries({ queryKey: ["supplier-properties"] });
      onClose();
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      for (const { field, message } of error.problem.errors ?? []) {
        setError(formFieldOf(field) as FieldPath<FormInput>, { message });
      }
    },
  });

  return (
    <Dialog title={room ? `Sửa ${room.name}` : "Thêm loại phòng"} onClose={onClose} dismissible={!save.isPending}>
      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={(event) => {
            event.stopPropagation();
            void handleSubmit((values) => save.mutate(values))(event);
          }}
          className="flex flex-col gap-4"
        >
          <TextField label="Tên loại phòng" required error={errors.name?.message} {...register("name")} />
          <TextField
            label="Loại giường"
            required
            placeholder="1 giường King"
            error={errors.bedType?.message}
            {...register("bedType")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Giá gốc mỗi đêm (₫)"
              required
              inputMode="numeric"
              placeholder="850000"
              error={errors.basePrice?.message}
              {...register("basePrice")}
            />
            <TextField
              label="Số phòng thực tế"
              required
              inputMode="numeric"
              error={errors.totalRooms?.message}
              {...register("totalRooms")}
            />
            <TextField
              label="Người lớn tối đa"
              required
              inputMode="numeric"
              error={errors.maxAdults?.message}
              {...register("maxAdults")}
            />
            <TextField
              label="Trẻ em tối đa"
              required
              inputMode="numeric"
              error={errors.maxChildren?.message}
              {...register("maxChildren")}
            />
            <TextField
              label="Diện tích (m²)"
              inputMode="numeric"
              error={errors.areaSqm?.message}
              {...register("areaSqm")}
            />
          </div>
          <TextArea label="Mô tả" error={errors.description?.message} {...register("description")} />
          <AmenityField legend="Tiện nghi trong phòng" />
          <details>
            <summary className="flex min-h-11 items-center font-medium text-brand-700">Ảnh loại phòng</summary>
            <ImageListField />
          </details>
          <Checkbox label="Đang bán loại phòng này" {...register("active")} />
          {room ? (
            <p className="text-sm text-muted">
              Đổi giá gốc hoặc số phòng không làm đổi các đêm đã mở bán. Sửa các đêm đó ở Lịch giá.
            </p>
          ) : null}
          {save.isError ? (
            <Alert tone="error" title="Chưa lưu được">
              {isApiError(save.error, "VERSION_CONFLICT")
                ? "Loại phòng vừa được sửa ở nơi khác. Đóng khung này, tải lại trang rồi sửa tiếp."
                : errorMessage(save.error)}
            </Alert>
          ) : null}
          <Button type="submit" pending={save.isPending} pendingLabel="Đang lưu…">
            Lưu loại phòng
          </Button>
        </form>
      </FormProvider>
    </Dialog>
  );
}
