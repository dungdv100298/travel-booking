"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { FormProvider, useForm, useWatch, type FieldPath } from "react-hook-form";
import { useApi } from "@/components/session/providers";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { SelectField, TextArea, TextField } from "@/components/ui/field";
import { ApiError, isApiError, unwrap } from "@/lib/api/error";
import type { ManagedProperty } from "@/lib/api/types";
import { cancellationPolicies, propertyTypeLabels } from "@/lib/labels";
import { AmenityField } from "./amenity-field";
import { ImageListField } from "./image-list-field";
import {
  emptyProperty,
  formFieldOf,
  propertySchema,
  toPropertyForm,
  toPropertyInput,
  type PropertyFormInput,
  type PropertyFormOutput,
} from "./property-schema";
import { SaveError } from "./submit-review";
import { propertyKey } from "./use-property";

type PropertyFormProps = {
  property?: ManagedProperty;
  /** Form được dựng lại sau mỗi lần lưu, nên thông báo đã lưu phải do component cha nhớ. */
  justSaved?: boolean;
  onSaved?: (version: number) => void;
};

export function PropertyForm({ property, justSaved = false, onSaved }: PropertyFormProps) {
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useForm<PropertyFormInput, unknown, PropertyFormOutput>({
    resolver: zodResolver(propertySchema),
    defaultValues: property ? toPropertyForm(property) : emptyProperty,
  });
  const { register, handleSubmit, setError, reset, control, formState } = form;
  const { errors, isDirty } = formState;
  const [shortDescription, description] = useWatch({ control, name: ["shortDescription", "description"] });

  const save = useMutation({
    mutationFn: (values: PropertyFormOutput) => {
      const input = toPropertyInput(values);
      return property
        ? unwrap(
            api.PUT("/api/v1/supplier/properties/{propertyId}", {
              params: { path: { propertyId: property.id } },
              body: { ...input, version: property.version },
            }),
          )
        : unwrap(api.POST("/api/v1/supplier/properties", { body: input }));
    },
    onSuccess: (saved) => {
      onSaved?.(saved.version);
      queryClient.setQueryData(propertyKey(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: ["supplier-properties"] });
      reset(property ? toPropertyForm(saved) : emptyProperty);
      if (!property) router.replace(`/supplier/properties/${saved.id}/rooms`);
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      for (const { field, message } of error.problem.errors ?? []) {
        setError(formFieldOf(field) as FieldPath<PropertyFormInput>, { message });
      }
    },
  });

  // Next giữ lại state của trang cũ khi chuyển trang; xóa kết quả để lần thêm sau bắt đầu lại từ đầu.
  const { reset: forgetResult } = save;
  useEffect(() => forgetResult, [forgetResult]);

  const conflict = isApiError(save.error, "VERSION_CONFLICT");

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="flex flex-col gap-5">
        <Section title="Thông tin cơ bản">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Loại hình" required error={errors.type?.message} {...register("type")}>
              {Object.entries(propertyTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
            <SelectField label="Hạng sao" error={errors.starRating?.message} {...register("starRating")}>
              <option value="">Không có</option>
              {[1, 2, 3, 4, 5].map((star) => (
                <option key={star} value={star}>
                  {star} sao
                </option>
              ))}
            </SelectField>
          </div>
          <TextField label="Tên chỗ nghỉ" required error={errors.name?.message} {...register("name")} />
          <TextField
            label="Mô tả ngắn"
            required
            hint={`Hiện ở kết quả tìm kiếm. ${shortDescription.length}/150 ký tự`}
            error={errors.shortDescription?.message}
            {...register("shortDescription")}
          />
          <TextArea
            label="Mô tả đầy đủ"
            rows={7}
            hint={`Cần ít nhất 100 ký tự để gửi duyệt. Đã nhập ${description.trim().length} ký tự`}
            error={errors.description?.message}
            {...register("description")}
          />
        </Section>

        <Section title="Vị trí">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Số nhà, tên đường" required error={errors.street?.message} {...register("street")} />
            <TextField label="Phường, xã" error={errors.ward?.message} {...register("ward")} />
            <TextField label="Quận, huyện" required error={errors.district?.message} {...register("district")} />
            <TextField label="Tỉnh, thành phố" required error={errors.city?.message} {...register("city")} />
            <TextField
              label="Vĩ độ"
              inputMode="decimal"
              placeholder="21.0365"
              hint="Cần có để gửi duyệt."
              error={errors.latitude?.message}
              {...register("latitude")}
            />
            <TextField
              label="Kinh độ"
              inputMode="decimal"
              placeholder="105.8482"
              hint="Cần có để gửi duyệt."
              error={errors.longitude?.message}
              {...register("longitude")}
            />
          </div>
        </Section>

        <Section title="Ảnh">
          <ImageListField />
        </Section>

        <Section title="Tiện nghi và chính sách">
          <AmenityField legend="Tiện nghi" />
          <TextArea
            label="Tiện nghi khác"
            hint="Mỗi dòng một tiện nghi."
            error={errors.customAmenities?.message}
            {...register("customAmenities")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Giờ nhận phòng" type="time" required error={errors.checkInTime?.message} {...register("checkInTime")} />
            <TextField label="Giờ trả phòng" type="time" required error={errors.checkOutTime?.message} {...register("checkOutTime")} />
            <SelectField label="Chính sách hủy" required {...register("cancellationPolicy")}>
              {Object.entries(cancellationPolicies).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
            <SelectField label="Cách xác nhận đặt phòng" required {...register("confirmationMode")}>
              <option value="INSTANT">Xác nhận tức thì</option>
              <option value="MANUAL">Tôi xác nhận từng đặt phòng</option>
            </SelectField>
          </div>
          <p>
            {/* Mở thẻ mới để không mất phần đang nhập. */}
            <a
              href="/supplier/policies#ncc-6"
              target="_blank"
              className="font-semibold text-brand-700 hover:underline"
            >
              Xem tỷ lệ hoàn của từng chính sách hủy (mở thẻ mới)
            </a>
          </p>
          <TextArea
            label="Nội quy"
            hint="Mỗi dòng một quy định, ví dụ: Không hút thuốc."
            error={errors.houseRules?.message}
            {...register("houseRules")}
          />
        </Section>

        <div className="flex flex-col gap-3">
          {property?.status === "APPROVED" ? (
            <Alert tone="warning">
              Đổi tên, địa chỉ hoặc tọa độ thì chỗ nghỉ phải được duyệt lại và tạm ẩn khỏi trang tìm kiếm.
            </Alert>
          ) : null}
          {conflict && property ? (
            <Alert tone="warning" title="Chỗ nghỉ vừa được sửa ở nơi khác">
              <p>Thay đổi của bạn chưa được lưu. Tải bản mới nhất sẽ bỏ nội dung bạn vừa nhập.</p>
              <Button
                variant="secondary"
                className="mt-2 w-fit"
                onClick={() => void queryClient.invalidateQueries({ queryKey: propertyKey(property.id) })}
              >
                Tải bản mới nhất
              </Button>
            </Alert>
          ) : save.isError ? (
            <Alert tone="error" title="Chưa lưu được">
              <SaveError error={save.error} />
            </Alert>
          ) : null}
          {justSaved && !isDirty ? <Alert tone="success">Đã lưu thay đổi.</Alert> : null}
          <Button type="submit" pending={save.isPending || (save.isSuccess && !property)} pendingLabel="Đang lưu…" className="self-start">
            {property ? "Lưu thay đổi" : "Lưu và thêm loại phòng"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-4 p-5 sm:p-6">
      <h2 className="display text-xl">{title}</h2>
      {children}
    </section>
  );
}
