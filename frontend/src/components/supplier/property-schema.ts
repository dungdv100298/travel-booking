import { z } from "zod";
import type { ManagedProperty, PropertyInput } from "@/lib/api/types";
import { allowedImageHosts, isAllowedImage } from "@/lib/image-hosts";

const lines = (maxItems: number, maxLength: number) =>
  z
    .string()
    .transform((text) =>
      text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .refine((items) => items.length <= maxItems, `Tối đa ${maxItems} dòng.`)
    .refine((items) => items.every((item) => item.length <= maxLength), `Mỗi dòng tối đa ${maxLength} ký tự.`);

const coordinate = (limit: number, label: string) =>
  z
    .string()
    .trim()
    .transform((text, context) => {
      if (text === "") return null;
      const value = Number(text.replace(",", "."));
      if (Number.isFinite(value) && Math.abs(value) <= limit) return value;
      context.addIssue({ code: "custom", message: `${label} phải là số từ -${limit} đến ${limit}.` });
      return z.NEVER;
    });

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Chọn giờ dạng 14:00.");

export const imagesSchema = z
  .array(
    z.object({
      url: z
        .string()
        .trim()
        .max(1000, "Đường dẫn quá dài.")
        .refine(isAllowedImage, `Dùng đường dẫn https từ: ${allowedImageHosts.join(", ")}.`),
      caption: z.string().trim().max(200, "Chú thích tối đa 200 ký tự."),
    }),
  )
  .max(50, "Tối đa 50 ảnh.");

export const propertySchema = z.object({
  name: z.string().trim().min(3, "Tên cần ít nhất 3 ký tự.").max(200, "Tên tối đa 200 ký tự."),
  type: z.enum(["HOTEL", "HOMESTAY", "VILLA", "RESORT", "APARTMENT"]),
  starRating: z.string().transform((value) => (value === "" ? null : Number(value))),
  shortDescription: z.string().trim().min(1, "Nhập mô tả ngắn.").max(150, "Mô tả ngắn tối đa 150 ký tự."),
  description: z.string().trim().max(10_000, "Mô tả tối đa 10.000 ký tự."),
  street: z.string().trim().min(1, "Nhập số nhà và tên đường.").max(200),
  ward: z.string().trim().max(100),
  district: z.string().trim().min(1, "Nhập quận hoặc huyện.").max(100),
  city: z.string().trim().min(1, "Nhập tỉnh hoặc thành phố.").max(100),
  latitude: coordinate(90, "Vĩ độ"),
  longitude: coordinate(180, "Kinh độ"),
  images: imagesSchema,
  amenities: z.array(z.string()),
  customAmenities: lines(30, 100),
  checkInTime: time,
  checkOutTime: time,
  cancellationPolicy: z.enum(["FLEXIBLE", "MODERATE", "STRICT", "NON_REFUNDABLE"]),
  confirmationMode: z.enum(["INSTANT", "MANUAL"]),
  houseRules: lines(30, 200),
});

export type PropertyFormInput = z.input<typeof propertySchema>;
export type PropertyFormOutput = z.output<typeof propertySchema>;

export function toPropertyInput(form: PropertyFormOutput): PropertyInput {
  const { street, ward, district, city, images, ...rest } = form;
  return {
    ...rest,
    address: { street, ward: ward || null, district, city },
    images: images.map(({ url, caption }) => ({ url, caption: caption || null })),
  };
}

export const emptyProperty: PropertyFormInput = {
  name: "",
  type: "HOTEL",
  starRating: "",
  shortDescription: "",
  description: "",
  street: "",
  ward: "",
  district: "",
  city: "",
  latitude: "",
  longitude: "",
  images: [],
  amenities: [],
  customAmenities: "",
  checkInTime: "14:00",
  checkOutTime: "12:00",
  cancellationPolicy: "FLEXIBLE",
  confirmationMode: "INSTANT",
  houseRules: "",
};

export function toPropertyForm(property: ManagedProperty): PropertyFormInput {
  return {
    name: property.name,
    type: property.type,
    starRating: property.starRating === null ? "" : String(property.starRating),
    shortDescription: property.shortDescription,
    description: property.description,
    street: property.address.street,
    ward: property.address.ward ?? "",
    district: property.address.district,
    city: property.address.city,
    latitude: property.latitude === null ? "" : String(property.latitude),
    longitude: property.longitude === null ? "" : String(property.longitude),
    images: property.images.map(({ url, caption }) => ({ url, caption: caption ?? "" })),
    amenities: property.amenities.map(({ code }) => code),
    customAmenities: property.customAmenities.join("\n"),
    checkInTime: property.checkInTime,
    checkOutTime: property.checkOutTime,
    cancellationPolicy: property.cancellationPolicy,
    confirmationMode: property.confirmationMode,
    houseRules: property.houseRules.join("\n"),
  };
}

/** `address.city` của API ứng với ô `city` trên form. */
export function formFieldOf(apiField: string): string {
  return apiField.replace(/^address\./, "").replace(/\[(\d+)\]/g, ".$1");
}
