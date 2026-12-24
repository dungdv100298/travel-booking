import { describe, expect, it } from "vitest";
import { clientIp } from "@/server/client-ip";
import { toInternalUrl } from "@/server/oidc";
import { emptyProperty, formFieldOf, propertySchema, toPropertyInput } from "@/components/supplier/property-schema";
import { parseSearch, searchHref } from "./search-params";
import { findNearestStays, parseStay } from "./stay";

const today = "2026-12-24";

describe("parseStay", () => {
  it("nhận ngày đúng và giới hạn số khách", () => {
    const { dates, occupancy } = parseStay({ checkin: "2026-12-31", checkout: "2027-01-02", adults: "99", rooms: "abc" }, today);
    expect(dates).toEqual({ checkIn: "2026-12-31", checkOut: "2027-01-02" });
    expect(occupancy).toEqual({ adults: 20, children: 0, rooms: 1 });
  });

  it.each([
    ["2026-12-23", "2026-12-25", "đã qua"],
    ["2026-12-26", "2026-12-26", "phải sau"],
    ["2026-12-26", "2027-02-26", "tối đa 30 đêm"],
    ["2026-02-30", "2026-03-02", "không hợp lệ"],
  ])("%s đến %s: %s", (checkin, checkout, message) => {
    const parsed = parseStay({ checkin, checkout }, today);
    expect(parsed.dates).toBeNull();
    expect(parsed.datesError).toContain(message);
  });
});

it("bộ lọc tìm kiếm đi qua URL không mất gì, giá trị lạ bị bỏ", () => {
  const params = { city: "ha-noi", type: ["HOTEL", "XYZ"], amenity: ["WIFI", "POOL"], min: "500000", sort: "PRICE_ASC" };
  const { filters, stay } = parseSearch(params);
  const href = new URL(searchHref(filters, stay), "http://x");
  expect(href.searchParams.getAll("type")).toEqual(["HOTEL"]);
  expect(href.searchParams.getAll("amenity")).toEqual(["WIFI", "POOL"]);
  expect(href.searchParams.get("min")).toBe("500000");
  expect(href.searchParams.get("sort")).toBe("PRICE_ASC");
});

it("tìm kỳ gần nhất còn đủ phòng liên tục", () => {
  const day = (date: string, availableRooms: number, price: number | null = 100) => ({
    date,
    status: availableRooms > 0 ? "AVAILABLE" : "SOLD_OUT",
    availableRooms,
    price,
  });
  const days = [
    day("2026-12-24", 1),
    day("2026-12-25", 0),
    day("2026-12-26", 2),
    day("2026-12-27", 2, 200),
    day("2026-12-28", 1),
    day("2026-12-29", 2),
    day("2026-12-30", 2),
  ];
  expect(findNearestStays(days, 2, 2)).toEqual([
    { checkIn: "2026-12-26", checkOut: "2026-12-28", averagePrice: 150 },
    { checkIn: "2026-12-29", checkOut: "2026-12-31", averagePrice: 100 },
  ]);
});

describe("form chỗ nghỉ", () => {
  const valid = {
    ...emptyProperty,
    name: "Nhà Bên Đồi",
    shortDescription: "Yên tĩnh",
    street: "7 Hoa Hồng",
    district: "Phường 4",
    city: "Đà Lạt",
    houseRules: "Không hút thuốc\n\n  Giữ yên lặng  ",
  };

  it("chuyển sang đúng dạng của API", () => {
    expect(toPropertyInput(propertySchema.parse(valid))).toMatchObject({
      starRating: null,
      latitude: null,
      address: { street: "7 Hoa Hồng", ward: null, district: "Phường 4", city: "Đà Lạt" },
      houseRules: ["Không hút thuốc", "Giữ yên lặng"],
    });
  });

  it("chỉ nhận ảnh HTTPS và tọa độ trong khoảng", () => {
    const result = propertySchema.safeParse({
      ...valid,
      latitude: "91",
      images: [{ url: "http://picsum.photos/a", caption: "" }],
    });
    const paths = result.error?.issues.map((issue) => issue.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["latitude", "images.0.url"]));
  });

  it("đưa lỗi của API về đúng ô", () => {
    expect(formFieldOf("address.city")).toBe("city");
    expect(formFieldOf("images[2].url")).toBe("images.2.url");
  });
});

describe("mạng nội bộ", () => {
  it("chỉ lấy IP do load balancer thêm vào", () => {
    expect(clientIp("1.1.1.1, 9.9.9.9")).toBe("9.9.9.9");
    expect(clientIp(null)).toBeNull();
  });

  it("chỉ đổi origin của Keycloak sang địa chỉ nội bộ", () => {
    const issuer = "http://localhost:8180/realms/travelbook";
    expect(toInternalUrl(`${issuer}/certs`, issuer, "http://keycloak:8080")).toBe("http://keycloak:8080/realms/travelbook/certs");
    expect(toInternalUrl("https://auth.example.com/realms/t", "https://auth.example.com/realms/t", "http://keycloak")).toBe(
      "http://keycloak/realms/t",
    );
    expect(toInternalUrl("https://other.example/x", issuer, "http://keycloak:8080")).toBe("https://other.example/x");
    expect(toInternalUrl(`${issuer}/certs`, issuer, "")).toBe(`${issuer}/certs`);
  });
});
