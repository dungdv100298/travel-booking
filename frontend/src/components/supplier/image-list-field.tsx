"use client";

import { ArrowUp, Trash2 } from "lucide-react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { PropertyImage } from "@/components/property/property-image";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { allowedImageHosts } from "@/lib/image-hosts";

type WithImages = { images: { url: string; caption: string }[] };

/** Đợt này API nhận URL ảnh, chưa có upload. */
export function ImageListField() {
  const { control, register, formState } = useFormContext<WithImages>();
  const { fields, append, remove, swap } = useFieldArray({ control, name: "images" });
  const images = useWatch({ control, name: "images" });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Dán đường dẫn ảnh https từ {allowedImageHosts.join(", ")}. Ảnh đầu tiên là ảnh bìa. Hệ thống chưa hỗ trợ tải ảnh lên.
      </p>
      <ol className="flex flex-col gap-4">
        {fields.map((field, index) => (
          <li key={field.id} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-[120px_1fr_auto]">
            <PropertyImage image={images[index]?.url} alt={`Ảnh ${index + 1}`} sizes="120px" className="h-24 rounded-md" />
            <div className="flex min-w-0 flex-col gap-3">
              <TextField
                label={index === 0 ? "Đường dẫn ảnh bìa" : `Đường dẫn ảnh ${index + 1}`}
                inputMode="url"
                error={formState.errors.images?.[index]?.url?.message}
                {...register(`images.${index}.url`)}
              />
              <TextField
                label="Chú thích"
                error={formState.errors.images?.[index]?.caption?.message}
                {...register(`images.${index}.caption`)}
              />
            </div>
            <div className="flex gap-1 sm:flex-col">
              <Button
                variant="ghost"
                aria-label={`Đưa ảnh ${index + 1} lên trước`}
                disabled={index === 0}
                onClick={() => swap(index, index - 1)}
              >
                <ArrowUp aria-hidden className="size-4" />
              </Button>
              <Button variant="ghost" aria-label={`Xóa ảnh ${index + 1}`} onClick={() => remove(index)}>
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        className="self-start"
        disabled={fields.length >= 50}
        onClick={() => append({ url: "", caption: "" })}
      >
        Thêm ảnh
      </Button>
    </div>
  );
}
