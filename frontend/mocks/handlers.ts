// Handler MSW theo contract, dùng chung cho mock server (Playwright) và test component.
import { HttpResponse, http, type JsonBodyType } from "msw";
import { addDays, nightsBetween, todayInVietnam } from "../src/lib/dates.ts";
import type {
  Amenity,
  Booking,
  BookingList,
  CreateBookingRequest,
  CreatePaymentRequest,
  DayOfWeek,
  Location,
  ManagedProperty,
  ManagedPropertyList,
  ManagedRoomType,
  Payment,
  PaymentRedirect,
  PropertyAvailability,
  PropertyDetail,
  PropertyInput,
  PropertySearchPage,
  PublicCalendarDay,
  RoomTypeInput,
  SupplierInventory,
  UpdateInventoryRequest,
} from "../src/lib/api/types.ts";
import { MockDb, MockProblem, amenities, slugify, type Actor } from "./db.ts";

const WEEKDAYS: DayOfWeek[] = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

const groups: Record<string, string[]> = {
  UPCOMING: ["PENDING", "PENDING_SUPPLIER", "CONFIRMED"],
  STAYING: ["CHECKED_IN"],
  PAST: ["CHECKED_OUT", "NO_SHOW"],
  CANCELLED: ["CANCELLED", "REFUNDED"],
};

function range(from: string, to: string): string[] {
  return Array.from({ length: nightsBetween(from, to) + 1 }, (_, index) => addDays(from, index));
}

type Context = { request: Request; params: Record<string, string | readonly string[] | undefined>; url: URL };

export function createHandlers(getDb: () => MockDb, authenticate: (request: Request) => Actor | null) {
  /** `T` là schema trong contract, nên trả sai cấu trúc là lỗi biên dịch. */
  function route<T extends JsonBodyType>(resolve: (context: Context) => Promise<T> | T, status = 200) {
    return async ({ request, params }: { request: Request; params: Context["params"] }) => {
      try {
        return HttpResponse.json(await resolve({ request, params, url: new URL(request.url) }), { status });
      } catch (error) {
        if (error instanceof MockProblem) {
          return new HttpResponse(JSON.stringify(error.body), {
            status: error.status,
            headers: { "content-type": "application/problem+json" },
          });
        }
        throw error;
      }
    };
  }

  function actor(request: Request, permission?: string): Actor {
    const user = authenticate(request);
    if (!user) throw new MockProblem(401, "UNAUTHENTICATED", "Chưa đăng nhập");
    if (permission && !user.permissions.includes(permission)) throw new MockProblem(403, "FORBIDDEN", "Không có quyền");
    return user;
  }

  const id = (value: unknown) => Number(value);
  const db = () => getDb();

  return [
    http.get(
      "*/api/v1/properties",
      route<PropertySearchPage>(({ url }) => {
        const query = url.searchParams;
        const page = Number(query.get("page") ?? 1);
        const size = Number(query.get("size") ?? 20);
        const city = slugify(query.get("city") ?? "");
        const types = query.getAll("type");
        const codes = query.getAll("amenities");
        const stars = query.getAll("starRating").map(Number);
        const policies = query.getAll("cancellationPolicy");
        const min = Number(query.get("minPrice") ?? 0);
        const max = Number(query.get("maxPrice") ?? Number.MAX_SAFE_INTEGER);
        const matched = db()
          .published()
          .map((property) => db().toPublic(property))
          .filter(
            (item) =>
              (!city || slugify(item.address.city).includes(city)) &&
              (types.length === 0 || types.includes(item.type)) &&
              (stars.length === 0 || stars.includes(item.starRating ?? 0)) &&
              (policies.length === 0 || policies.includes(item.cancellationPolicy)) &&
              codes.every((code) => item.amenities.some((amenity) => amenity.code === code)) &&
              (item.priceFrom ?? 0) >= min &&
              (item.priceFrom ?? 0) <= max,
          );
        const direction = query.get("sort") === "PRICE_ASC" ? 1 : query.get("sort") === "PRICE_DESC" ? -1 : 0;
        const sorted = direction
          ? matched.toSorted((a, b) => direction * ((a.priceFrom ?? 0) - (b.priceFrom ?? 0)))
          : matched;
        return {
          items: sorted.slice((page - 1) * size, page * size),
          page,
          size,
          totalItems: sorted.length,
          totalPages: Math.ceil(sorted.length / size),
        };
      }),
    ),
    http.get(
      "*/api/v1/properties/:idOrSlug",
      route<PropertyDetail>(({ params }) => {
        const property = db()
          .published()
          .find((item) => item.slug === params.idOrSlug || String(item.id) === params.idOrSlug);
        if (!property) throw new MockProblem(404, "NOT_FOUND", "Không tìm thấy chỗ nghỉ");
        return db().toDetail(property);
      }),
    ),
    http.get(
      "*/api/v1/locations",
      route<Location[]>(({ url }) => {
        const q = slugify(url.searchParams.get("q") ?? "");
        const counts = new Map<string, number>();
        for (const { address } of db().published()) counts.set(address.city, (counts.get(address.city) ?? 0) + 1);
        return [...counts]
          .map(([city, propertyCount]) => ({ city, citySlug: slugify(city), propertyCount }))
          .filter((item) => item.citySlug.includes(q))
          .toSorted((a, b) => b.propertyCount - a.propertyCount)
          .slice(0, Number(url.searchParams.get("limit") ?? 8));
      }),
    ),
    http.get("*/api/v1/amenities", route<Amenity[]>(() => amenities)),
    http.get(
      "*/api/v1/availability",
      route<PropertyAvailability[]>(({ url }) => {
        const query = url.searchParams;
        const ids = query.getAll("propertyIds").flatMap((value) => value.split(",").map(Number));
        const stay = {
          checkIn: query.get("checkIn") ?? "",
          checkOut: query.get("checkOut") ?? "",
          rooms: Number(query.get("rooms") ?? 1),
          adults: Number(query.get("adults") ?? 1),
          children: Number(query.get("children") ?? 0),
        };
        if (!(stay.checkOut > stay.checkIn) || stay.checkIn < todayInVietnam()) {
          throw new MockProblem(400, "VALIDATION_ERROR", "Khoảng ngày không hợp lệ");
        }
        return db()
          .published()
          .filter((property) => ids.includes(property.id))
          .map((property) => ({
            propertyId: property.id,
            roomTypes: property.roomTypes.filter((room) => room.active).map((room) => db().availability(room, stay)),
          }));
      }),
    ),
    http.get(
      "*/api/v1/room-types/:roomTypeId/calendar",
      route<{ roomTypeId: number; days: PublicCalendarDay[] }>(({ params, url }) => {
        const roomTypeId = id(params.roomTypeId);
        db().findRoom(roomTypeId);
        return {
          roomTypeId,
          days: range(url.searchParams.get("from")!, url.searchParams.get("to")!).map((date) => {
            const day = db().inventoryDay(roomTypeId, date);
            const status = !day.open ? "NOT_OPEN" : day.blocked ? "BLOCKED" : day.available > 0 ? "AVAILABLE" : "SOLD_OUT";
            return { date, status, price: day.price, availableRooms: day.available };
          }),
        };
      }),
    ),

    http.post("*/api/v1/bookings", async ({ request }) => {
      let status = 201;
      const respond = route<Booking>(async () => {
        const client = actor(request, "booking:create");
        const key = request.headers.get("idempotency-key");
        if (!key) throw new MockProblem(400, "VALIDATION_ERROR", "Thiếu Idempotency-Key");
        const { booking, created } = db().createBooking((await request.json()) as CreateBookingRequest, key, client);
        status = created ? 201 : 200;
        return booking;
      });
      const response = await respond({ request, params: {} });
      return response.ok ? new HttpResponse(response.body, { status, headers: response.headers }) : response;
    }),
    http.get(
      "*/api/v1/bookings",
      route<BookingList>(({ request, url }) => {
        const group = url.searchParams.get("group");
        return { items: db().listBookings(actor(request), group ? (groups[group] ?? []) : null), nextCursor: null };
      }),
    ),
    http.get(
      "*/api/v1/bookings/:bookingId",
      route<Booking>(({ request, params }) => db().getBooking(id(params.bookingId), actor(request))),
    ),
    http.post(
      "*/api/v1/bookings/:bookingId/cancel",
      route<Booking>(async ({ request, params }) => {
        const client = actor(request);
        const { reason } = (await request.json()) as { reason: string };
        return db().cancelBooking(id(params.bookingId), client, reason);
      }),
    ),

    http.post(
      "*/api/v1/payments",
      route<PaymentRedirect>(async ({ request }) => {
        const client = actor(request, "booking:create");
        if (!request.headers.get("idempotency-key")) {
          throw new MockProblem(400, "VALIDATION_ERROR", "Thiếu Idempotency-Key");
        }
        const { bookingId } = (await request.json()) as CreatePaymentRequest;
        const { txnRef, payment, expiresAt } = db().startPayment(bookingId, client);
        const page = new URL("/simulator", request.url);
        page.search = new URLSearchParams({ txnRef, bookingId: String(bookingId) }).toString();
        return { paymentId: payment.id, redirectUrl: page.href, expiresAt };
      }),
    ),
    http.get(
      "*/api/v1/payments",
      route<Payment>(({ request, url }) => db().getPayment(id(url.searchParams.get("bookingId")), actor(request))),
    ),

    http.get(
      "*/api/v1/supplier/properties",
      route<ManagedPropertyList>(({ request }) => {
        const owner = actor(request, "property:write");
        const mine = db().properties.filter((property) => property.supplierId === owner.id);
        return { items: mine.map((property) => db().toSummary(property)), nextCursor: null };
      }),
    ),
    http.post(
      "*/api/v1/supplier/properties",
      route<ManagedProperty>(async ({ request }) => {
        const owner = actor(request, "property:write");
        return db().toManaged(db().createProperty((await request.json()) as PropertyInput, owner));
      }, 201),
    ),
    http.get(
      "*/api/v1/supplier/properties/:propertyId",
      route<ManagedProperty>(({ request, params }) =>
        db().toManaged(db().owned(id(params.propertyId), actor(request, "property:write").id)),
      ),
    ),
    http.put(
      "*/api/v1/supplier/properties/:propertyId",
      route<ManagedProperty>(async ({ request, params }) => {
        const property = db().owned(id(params.propertyId), actor(request, "property:write").id);
        db().updateProperty(property, (await request.json()) as PropertyInput & { version: number });
        return db().toManaged(property);
      }),
    ),
    http.post(
      "*/api/v1/supplier/properties/:propertyId/submit",
      route<ManagedProperty>(({ request, params }) => {
        const property = db().owned(id(params.propertyId), actor(request, "property:write").id);
        db().submit(property);
        return db().toManaged(property);
      }),
    ),
    http.post(
      "*/api/v1/supplier/properties/:propertyId/room-types",
      route<ManagedRoomType>(async ({ request, params }) => {
        const property = db().owned(id(params.propertyId), actor(request, "property:write").id);
        return db().saveRoomType(property, (await request.json()) as RoomTypeInput);
      }, 201),
    ),
    http.put(
      "*/api/v1/supplier/properties/:propertyId/room-types/:roomTypeId",
      route<ManagedRoomType>(async ({ request, params }) => {
        const property = db().owned(id(params.propertyId), actor(request, "property:write").id);
        return db().saveRoomType(property, (await request.json()) as RoomTypeInput & { version: number }, id(params.roomTypeId));
      }),
    ),
    http.get(
      "*/api/v1/supplier/room-types/:roomTypeId/inventory",
      route<SupplierInventory>(({ request, params, url }) => {
        const owner = actor(request, "inventory:write");
        return inventory(db(), id(params.roomTypeId), owner, url.searchParams.get("from")!, url.searchParams.get("to")!);
      }),
    ),
    http.put(
      "*/api/v1/supplier/room-types/:roomTypeId/inventory",
      route<SupplierInventory>(async ({ request, params }) => {
        const owner = actor(request, "inventory:write");
        const body = (await request.json()) as UpdateInventoryRequest;
        const roomTypeId = id(params.roomTypeId);
        const { room } = ownedRoom(db(), roomTypeId, owner);
        const days = body.daysOfWeek;
        const dates = range(body.from, body.to).filter(
          (date) => !days?.length || days.includes(WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]!),
        );
        db().setNights(room, dates, {
          price: body.price ?? undefined,
          total: body.totalRooms ?? undefined,
          blocked: body.blocked ?? undefined,
          blockReason: body.blockReason,
        });
        return inventory(db(), roomTypeId, owner, body.from, body.to);
      }),
    ),

    http.get(
      "*/api/v1/admin/properties",
      route<ManagedPropertyList>(({ request, url }) => {
        actor(request, "property:review");
        const status = url.searchParams.get("status") ?? "PENDING_REVIEW";
        const items = db().properties.filter((property) => property.status === status);
        return { items: items.map((property) => db().toSummary(property)), nextCursor: null };
      }),
    ),
    http.get(
      "*/api/v1/admin/properties/:propertyId",
      route<ManagedProperty>(({ request, params }) => {
        actor(request, "property:review");
        return db().toManaged(db().byId(id(params.propertyId)));
      }),
    ),
    ...(["approve", "reject"] as const).map((action) =>
      http.post(
        `*/api/v1/admin/properties/:propertyId/${action}`,
        route<ManagedProperty>(async ({ request, params }) => {
          actor(request, "property:review");
          const body = (await request.json()) as { version: number; reason?: string };
          const property = db().byId(id(params.propertyId));
          db().decide(property, body.version, action === "reject" ? (body.reason ?? "") : null);
          return db().toManaged(property);
        }),
      ),
    ),
  ];
}

function ownedRoom(db: MockDb, roomTypeId: number, owner: Actor) {
  const found = db.findRoom(roomTypeId);
  db.owned(found.property.id, owner.id);
  return found;
}

function inventory(db: MockDb, roomTypeId: number, owner: Actor, from: string, to: string): SupplierInventory {
  const { property, room } = ownedRoom(db, roomTypeId, owner);
  return {
    roomTypeId,
    propertyId: property.id,
    roomTypeName: room.name,
    basePrice: room.basePrice,
    totalRooms: room.totalRooms,
    days: range(from, to).map((date) => db.inventoryDay(roomTypeId, date)),
  };
}
