import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { ApiError, unwrap } from "@/lib/api/error";
import type { Amenity, Location, PropertyAvailability, PropertyDetail, PropertySearchPage, PropertySummary, SearchQuery } from "@/lib/api/types";
import { findNearestStays, type Stay } from "@/lib/stay";
import { addDays, nightsBetween } from "@/lib/dates";
import { requestApi, sharedApi } from "./gateway";

/** Danh sách nổi bật: property mới duyệt chưa có tag riêng, nên dựa vào TTL ngắn. */
export async function getFeaturedProperties(): Promise<PropertySummary[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });
  cacheTag("properties");
  const page = await unwrap(sharedApi().GET("/api/v1/properties", { params: { query: { size: 8 } } }));
  cacheTag(...page.items.map((item) => `property:${item.id}`));
  return page.items;
}

export async function getPopularLocations(): Promise<Location[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });
  cacheTag("cities");
  return unwrap(sharedApi().GET("/api/v1/locations", { params: { query: { limit: 6 } } }));
}

export async function getAmenities(): Promise<Amenity[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag("amenities");
  return unwrap(sharedApi().GET("/api/v1/amenities"));
}

/** Phần khung của trang chi tiết. Backend xóa tag `property:{id}` khi supplier sửa. */
export async function getPropertyDetail(slug: string): Promise<PropertyDetail | null> {
  "use cache";
  try {
    const property = await unwrap(
      sharedApi().GET("/api/v1/properties/{idOrSlug}", { params: { path: { idOrSlug: slug } } }),
    );
    cacheLife({ stale: 60, revalidate: 3600, expire: 7200 });
    cacheTag(`property:${property.id}`);
    return property;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      // Chỉ nhớ "không tồn tại" trong 30 giây, để property vừa duyệt sớm hiện ra.
      cacheLife({ stale: 0, revalidate: 30, expire: 30 });
      return null;
    }
    throw error;
  }
}

/** Bản không cache cho checkout. */
export async function getFreshProperty(slug: string): Promise<PropertyDetail | null> {
  const api = await requestApi();
  try {
    return await unwrap(api.GET("/api/v1/properties/{idOrSlug}", { params: { path: { idOrSlug: slug } } }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function searchProperties(query: SearchQuery): Promise<PropertySearchPage> {
  const api = await requestApi();
  return unwrap(api.GET("/api/v1/properties", { params: { query } }));
}

/** Không cache: tồn phòng và giá luôn lấy từ server. */
export async function getAvailability(propertyIds: number[], stay: Stay): Promise<Map<number, PropertyAvailability>> {
  if (propertyIds.length === 0) return new Map();
  const api = await requestApi();
  const items = await unwrap(api.GET("/api/v1/availability", { params: { query: { propertyIds, ...stay } } }));
  return new Map(items.map((item) => [item.propertyId, item]));
}

/** Gợi ý ngày khác khi mọi loại phòng đều hết. Lỗi ở đây không được làm hỏng trang. */
export async function suggestOtherStays(roomTypeIds: number[], stay: Stay) {
  const api = await requestApi();
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const calendars = await Promise.allSettled(
    roomTypeIds.slice(0, 3).map((roomTypeId) =>
      unwrap(
        api.GET("/api/v1/room-types/{roomTypeId}/calendar", {
          params: { path: { roomTypeId }, query: { from: stay.checkIn, to: addDays(stay.checkIn, 60) } },
        }),
      ),
    ),
  );
  return calendars
    .flatMap((result) => (result.status === "fulfilled" ? findNearestStays(result.value.days, nights, stay.rooms) : []))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
    .filter((item, index, list) => list.findIndex((other) => other.checkIn === item.checkIn) === index)
    .slice(0, 2);
}
