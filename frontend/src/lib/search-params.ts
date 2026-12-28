import type { CancellationPolicy, PropertyType, SearchQuery } from "./api/types";
import { all, first, parseStay, stayParams, type ParsedStay, type RawSearchParams } from "./stay";

/** catalog-service chỉ cache kết quả có đúng cỡ trang này (CachedSearchService.CACHED_SIZE). */
export const PAGE_SIZE = 12;

const TYPES: readonly PropertyType[] = ["HOTEL", "HOMESTAY", "VILLA", "RESORT", "APARTMENT"];
const POLICIES: readonly CancellationPolicy[] = ["FLEXIBLE", "MODERATE", "STRICT", "NON_REFUNDABLE"];
const SORTS = ["RECOMMENDED", "PRICE_ASC", "PRICE_DESC"] as const;

export type SearchFilters = {
  city: string;
  type: PropertyType[];
  starRating: number[];
  amenities: string[];
  cancellationPolicy: CancellationPolicy[];
  minPrice: number | null;
  maxPrice: number | null;
  sort: (typeof SORTS)[number];
  page: number;
};

function oneOf<T extends string>(allowed: readonly T[], values: string[]): T[] {
  return allowed.filter((item) => values.includes(item));
}

function price(value: string | undefined): number | null {
  const digits = value?.replace(/[.,\s]/g, "");
  return digits && /^\d{1,12}$/.test(digits) ? Number(digits) : null;
}

/** Bỏ qua giá trị lạ trên URL thay vì báo lỗi, để link cũ vẫn mở được. */
export function parseSearch(params: RawSearchParams): { filters: SearchFilters; stay: ParsedStay } {
  const page = Number(first(params.page));
  const sort = SORTS.find((item) => item === first(params.sort)) ?? "RECOMMENDED";
  return {
    stay: parseStay(params),
    filters: {
      city: (first(params.city) ?? "").trim().slice(0, 100),
      type: oneOf(TYPES, all(params.type)),
      starRating: [5, 4, 3, 2, 1].filter((star) => all(params.star).includes(String(star))),
      amenities: all(params.amenity).filter((code) => /^[A-Z0-9_]{1,50}$/.test(code)),
      cancellationPolicy: oneOf(POLICIES, all(params.policy)),
      minPrice: price(first(params.min)),
      maxPrice: price(first(params.max)),
      sort,
      page: Number.isInteger(page) && page >= 1 && page <= 500 ? page : 1,
    },
  };
}

export function toSearchQuery(filters: SearchFilters): SearchQuery {
  return {
    city: filters.city || undefined,
    type: filters.type.length ? filters.type : undefined,
    starRating: filters.starRating.length ? filters.starRating : undefined,
    amenities: filters.amenities.length ? filters.amenities : undefined,
    cancellationPolicy: filters.cancellationPolicy.length ? filters.cancellationPolicy : undefined,
    minPrice: filters.minPrice ?? undefined,
    maxPrice: filters.maxPrice ?? undefined,
    sort: filters.sort,
    page: filters.page,
    size: PAGE_SIZE,
  };
}

export function searchHref(filters: Partial<SearchFilters>, stay: ParsedStay): string {
  const params = new URLSearchParams();
  if (filters.city) params.set("city", filters.city);
  for (const [key, value] of stayParams(stay.occupancy, stay.dates)) params.set(key, value);
  filters.type?.forEach((value) => params.append("type", value));
  filters.starRating?.forEach((value) => params.append("star", String(value)));
  filters.amenities?.forEach((value) => params.append("amenity", value));
  filters.cancellationPolicy?.forEach((value) => params.append("policy", value));
  if (filters.minPrice != null) params.set("min", String(filters.minPrice));
  if (filters.maxPrice != null) params.set("max", String(filters.maxPrice));
  if (filters.sort && filters.sort !== "RECOMMENDED") params.set("sort", filters.sort);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  return `/search?${params}`;
}

export function activeFilterCount(filters: SearchFilters): number {
  return (
    filters.type.length +
    filters.starRating.length +
    filters.amenities.length +
    filters.cancellationPolicy.length +
    (filters.minPrice !== null ? 1 : 0) +
    (filters.maxPrice !== null ? 1 : 0)
  );
}
