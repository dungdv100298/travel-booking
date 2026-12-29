// Dữ liệu và quy tắc của backend giả. Kiểu lấy từ contract nên lệch contract là lỗi biên dịch.
import { addDays, nightsBetween, todayInVietnam } from "../src/lib/dates.ts";
import type {
  Amenity,
  Booking,
  BookingSummary,
  CreateBookingRequest,
  InventoryDay,
  ManagedProperty,
  ManagedPropertySummary,
  ManagedRoomType,
  Payment,
  PriceBreakdown,
  PropertyDetail,
  PropertyInput,
  PropertySummary,
  RoomTypeAvailability,
  RoomTypeInput,
} from "../src/lib/api/types.ts";

export type Actor = { id: string; name: string; permissions: string[] };

type Night = { price: number; total: number; held: number; booked: number; blockReason: string | null; blocked: boolean };
type StoredBooking = { ownerId: string; booking: Booking; idempotencyKey: string; request: string };

export const amenities: Amenity[] = [
  { code: "WIFI", name: "Wifi miễn phí" },
  { code: "POOL", name: "Hồ bơi" },
  { code: "BREAKFAST", name: "Bữa sáng" },
  { code: "PARKING", name: "Bãi đỗ xe" },
  { code: "GYM", name: "Phòng gym" },
  { code: "SPA", name: "Spa" },
];

export class MockProblem extends Error {
  readonly status: number;
  readonly body: Record<string, unknown>;
  constructor(status: number, code: string, detail: string, extra: Record<string, unknown> = {}) {
    super(detail);
    this.status = status;
    this.body = { type: "about:blank", title: code, status, code, detail, ...extra };
  }
}

const notFound = () => new MockProblem(404, "NOT_FOUND", "Không tìm thấy dữ liệu");

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function toAmenities(codes: string[] | undefined): Amenity[] {
  return (codes ?? []).flatMap((code) => amenities.find((item) => item.code === code) ?? []);
}

export class MockDb {
  holdSeconds = 15 * 60;
  properties: ManagedProperty[] = [];
  private nights = new Map<string, Night>();
  private bookings: StoredBooking[] = [];
  private payments = new Map<string, Payment>();
  private nextId = 100;

  constructor() {
    this.seed();
  }

  // ---- Property ----

  toSummary(property: ManagedProperty): ManagedPropertySummary {
    const { roomTypes, ...rest } = property;
    const prices = roomTypes.filter((room) => room.active).map((room) => room.basePrice);
    const { description: _d, customAmenities: _c, checkInTime: _i, checkOutTime: _o, houseRules: _h, ...summary } = rest;
    return { ...summary, roomTypeCount: roomTypes.length, priceFrom: prices.length ? Math.min(...prices) : null };
  }

  toPublic(property: ManagedProperty): PropertySummary {
    const { supplierId: _1, supplierName: _2, status: _3, roomTypeCount: _4, rejectionReason: _5, submittedAt: _6, createdAt: _7, updatedAt: _8, version: _9, ...summary } =
      this.toSummary(property);
    return summary;
  }

  toDetail(property: ManagedProperty): PropertyDetail {
    return {
      ...this.toPublic(property),
      description: property.description,
      customAmenities: property.customAmenities,
      checkInTime: property.checkInTime,
      checkOutTime: property.checkOutTime,
      houseRules: property.houseRules,
      roomTypes: property.roomTypes
        .filter((room) => room.active)
        .map(({ totalRooms: _t, active: _a, version: _v, ...room }) => room),
      updatedAt: property.updatedAt,
    };
  }

  toManaged(property: ManagedProperty): ManagedProperty {
    return { ...property, ...this.toSummary(property) };
  }

  published(): ManagedProperty[] {
    return this.properties.filter((property) => property.status === "APPROVED");
  }

  owned(id: number, supplierId: string): ManagedProperty {
    const property = this.properties.find((item) => item.id === id && item.supplierId === supplierId);
    if (!property) throw notFound();
    return property;
  }

  byId(id: number): ManagedProperty {
    const property = this.properties.find((item) => item.id === id);
    if (!property) throw notFound();
    return property;
  }

  createProperty(input: PropertyInput, owner: Actor): ManagedProperty {
    const id = this.nextId++;
    const now = new Date().toISOString();
    const property: ManagedProperty = {
      ...this.fields(input),
      id,
      slug: slugify(input.name),
      priceFrom: null,
      supplierId: owner.id,
      supplierName: owner.name,
      status: "DRAFT",
      roomTypeCount: 0,
      rejectionReason: null,
      submittedAt: null,
      createdAt: now,
      updatedAt: now,
      version: 0,
      roomTypes: [],
    };
    this.properties.unshift(property);
    return property;
  }

  private fields(input: PropertyInput) {
    return {
      name: input.name,
      type: input.type,
      starRating: input.starRating ?? null,
      shortDescription: input.shortDescription,
      description: input.description,
      address: input.address,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      images: input.images ?? [],
      amenities: toAmenities(input.amenities),
      customAmenities: input.customAmenities ?? [],
      checkInTime: input.checkInTime,
      checkOutTime: input.checkOutTime,
      cancellationPolicy: input.cancellationPolicy,
      confirmationMode: input.confirmationMode,
      houseRules: input.houseRules ?? [],
    };
  }

  checkVersion(entity: { version: number }, version: number) {
    if (entity.version !== version) {
      throw new MockProblem(409, "VERSION_CONFLICT", "Dữ liệu vừa được sửa ở nơi khác. Hãy tải lại rồi sửa tiếp.");
    }
  }

  private bump(property: ManagedProperty) {
    property.version += 1;
    property.updatedAt = new Date().toISOString();
  }

  updateProperty(property: ManagedProperty, input: PropertyInput & { version: number }) {
    this.checkVersion(property, input.version);
    const moved =
      property.name !== input.name || JSON.stringify(property.address) !== JSON.stringify(input.address);
    const fields = this.fields(input);
    // Property đang chờ duyệt hoặc đã duyệt phải luôn đủ điều kiện gửi duyệt.
    if (property.status === "PENDING_REVIEW" || property.status === "APPROVED") {
      this.checkComplete({ ...property, ...fields });
    }
    Object.assign(property, fields);
    if (property.status === "APPROVED" && moved) property.status = "PENDING_REVIEW";
    this.bump(property);
  }

  submit(property: ManagedProperty) {
    if (property.status !== "DRAFT" && property.status !== "REJECTED") {
      throw new MockProblem(409, "INVALID_STATUS", "Trạng thái hiện tại không cho phép gửi duyệt");
    }
    this.checkComplete(property);
    property.status = "PENDING_REVIEW";
    property.submittedAt = new Date().toISOString();
    property.rejectionReason = null;
    this.bump(property);
  }

  private checkComplete(property: ManagedProperty) {
    const errors: { field: string; message: string }[] = [];
    if (property.images.length < 5) errors.push({ field: "images", message: "Cần ít nhất 5 ảnh" });
    if (property.description.length < 100) errors.push({ field: "description", message: "Mô tả cần từ 100 ký tự" });
    if (property.latitude === null || property.longitude === null) errors.push({ field: "location", message: "Cần tọa độ" });
    if (!property.roomTypes.some((room) => room.active)) errors.push({ field: "roomTypes", message: "Cần ít nhất một loại phòng" });
    if (errors.length > 0) {
      throw new MockProblem(422, "PROPERTY_INCOMPLETE", "Property chưa đủ thông tin để gửi duyệt", { errors });
    }
  }

  decide(property: ManagedProperty, version: number, rejection: string | null) {
    if (property.status !== "PENDING_REVIEW") {
      throw new MockProblem(409, "INVALID_STATUS", "Chỗ nghỉ này đã được xử lý");
    }
    this.checkVersion(property, version);
    property.status = rejection === null ? "APPROVED" : "REJECTED";
    property.rejectionReason = rejection;
    this.bump(property);
  }

  // ---- Loại phòng ----

  saveRoomType(property: ManagedProperty, input: RoomTypeInput & { version?: number }, roomTypeId?: number): ManagedRoomType {
    const fields = {
      name: input.name,
      description: input.description ?? "",
      areaSqm: input.areaSqm ?? null,
      bedType: input.bedType,
      maxAdults: input.maxAdults,
      maxChildren: input.maxChildren,
      amenities: toAmenities(input.amenities),
      images: input.images ?? [],
      basePrice: input.basePrice,
      totalRooms: input.totalRooms,
      active: input.active ?? true,
    };
    if (roomTypeId === undefined) {
      const room = { ...fields, id: this.nextId++, version: 0 };
      property.roomTypes.push(room);
      return room;
    }
    const room = property.roomTypes.find((item) => item.id === roomTypeId);
    if (!room) throw notFound();
    this.checkVersion(room, input.version ?? -1);
    Object.assign(room, fields, { version: room.version + 1 });
    return room;
  }

  findRoom(roomTypeId: number): { property: ManagedProperty; room: ManagedRoomType } {
    for (const property of this.properties) {
      const room = property.roomTypes.find((item) => item.id === roomTypeId);
      if (room) return { property, room };
    }
    throw notFound();
  }

  // ---- Tồn phòng ----

  night(roomTypeId: number, date: string): Night | undefined {
    return this.nights.get(`${roomTypeId}:${date}`);
  }

  private available(night: Night | undefined): number {
    return night && !night.blocked ? night.total - night.held - night.booked : 0;
  }

  inventoryDay(roomTypeId: number, date: string): InventoryDay {
    const night = this.night(roomTypeId, date);
    if (!night) {
      return { date, open: false, blocked: false, blockReason: null, price: null, total: 0, held: 0, booked: 0, available: 0 };
    }
    const { price, total, held, booked, blocked, blockReason } = night;
    return { date, open: true, blocked, blockReason, price, total, held, booked, available: this.available(night) };
  }

  setNights(room: ManagedRoomType, dates: string[], change: { price?: number; total?: number; blocked?: boolean; blockReason?: string | null }) {
    if (change.total !== undefined && change.total > room.totalRooms) {
      throw new MockProblem(422, "TOTAL_EXCEEDS_ROOMS", `Loại phòng này chỉ có ${room.totalRooms} phòng`);
    }
    for (const date of dates) {
      const night = this.night(room.id, date);
      if (night && change.total !== undefined && change.total < night.held + night.booked) {
        throw new MockProblem(409, "INVENTORY_BELOW_BOOKED", "Số phòng nhỏ hơn số đã giữ hoặc đã đặt của một đêm");
      }
    }
    for (const date of dates) {
      const night = this.night(room.id, date) ?? {
        price: room.basePrice,
        total: room.totalRooms,
        held: 0,
        booked: 0,
        blocked: false,
        blockReason: null,
      };
      night.price = change.price ?? night.price;
      night.total = change.total ?? night.total;
      night.blocked = change.blocked ?? night.blocked;
      night.blockReason = night.blocked ? (change.blockReason ?? night.blockReason) : null;
      this.nights.set(`${room.id}:${date}`, night);
    }
  }

  private stayNights(checkIn: string, checkOut: string): string[] {
    return Array.from({ length: nightsBetween(checkIn, checkOut) }, (_, index) => addDays(checkIn, index));
  }

  price(roomTypeId: number, checkIn: string, checkOut: string, rooms: number): PriceBreakdown | null {
    const nightlyPrices = this.stayNights(checkIn, checkOut).map((date) => ({ date, price: this.night(roomTypeId, date)?.price }));
    if (nightlyPrices.some((night) => night.price === undefined)) return null;
    const prices = nightlyPrices.map(({ date, price }) => ({ date, price: price! }));
    const nightly = prices.reduce((sum, night) => sum + night.price, 0);
    const subtotal = nightly * rooms;
    const taxAmount = Math.round(subtotal * 0.1);
    const serviceFee =
      subtotal < 1_000_000
        ? 50_000
        : subtotal <= 5_000_000
          ? Math.round(subtotal * 0.05)
          : Math.min(500_000, Math.round(subtotal * 0.03));
    return {
      nightlyPrices: prices,
      averageNightlyPrice: Math.round(nightly / prices.length),
      subtotal,
      taxAmount,
      serviceFee,
      discountAmount: 0,
      totalAmount: subtotal + taxAmount + serviceFee,
    };
  }

  availability(
    room: ManagedRoomType,
    stay: { checkIn: string; checkOut: string; rooms: number; adults: number; children: number },
  ): RoomTypeAvailability {
    this.expireHolds();
    const availableRooms = Math.min(
      ...this.stayNights(stay.checkIn, stay.checkOut).map((date) => this.available(this.night(room.id, date))),
    );
    const fits = stay.adults <= room.maxAdults * stay.rooms && stay.children <= room.maxChildren * stay.rooms;
    const enough = availableRooms >= stay.rooms;
    return {
      roomTypeId: room.id,
      availableRooms,
      bookable: fits && enough,
      reason: !fits ? "CAPACITY_EXCEEDED" : !enough ? "NOT_ENOUGH_ROOMS" : null,
      price: this.price(room.id, stay.checkIn, stay.checkOut, stay.rooms),
    };
  }

  // ---- Booking ----

  createBooking(request: CreateBookingRequest, idempotencyKey: string, client: Actor): { booking: Booking; created: boolean } {
    this.expireHolds();
    const serialized = JSON.stringify(request);
    const previous = this.bookings.find((item) => item.ownerId === client.id && item.idempotencyKey === idempotencyKey);
    if (previous) {
      if (previous.request !== serialized) {
        throw new MockProblem(422, "IDEMPOTENCY_KEY_REUSED", "Idempotency-Key đã dùng cho nội dung khác");
      }
      return { booking: this.fresh(previous.booking), created: false };
    }

    const { property, room } = this.findRoom(request.roomTypeId);
    if (property.status !== "APPROVED" || !room.active) throw notFound();
    const offer = this.availability(room, request);
    if (offer.reason === "CAPACITY_EXCEEDED") {
      throw new MockProblem(422, "CAPACITY_EXCEEDED", "Số khách vượt sức chứa của phòng");
    }
    const held = this.bookings.find(
      ({ ownerId, booking }) =>
        ownerId === client.id &&
        booking.status === "PENDING" &&
        booking.roomType.id === room.id &&
        booking.checkIn === request.checkIn &&
        booking.checkOut === request.checkOut,
    );
    if (held) {
      throw new MockProblem(409, "BOOKING_ALREADY_HELD", "Bạn đang giữ loại phòng này trong đúng ngày đã chọn", {
        bookingId: held.booking.id,
      });
    }
    const nights = this.stayNights(request.checkIn, request.checkOut);
    if (!offer.bookable || !offer.price) {
      throw new MockProblem(409, "ROOM_UNAVAILABLE", "Phòng vừa hết trong khoảng ngày bạn chọn", {
        unavailableDates: nights.filter((date) => this.available(this.night(room.id, date)) < request.rooms),
      });
    }
    if (request.expectedTotalAmount != null && request.expectedTotalAmount !== offer.price.totalAmount) {
      throw new MockProblem(409, "PRICE_CHANGED", "Giá vừa thay đổi", { currentTotalAmount: offer.price.totalAmount });
    }

    for (const date of nights) this.night(room.id, date)!.held += request.rooms;
    const now = new Date();
    const id = this.nextId++;
    const booking: Booking = {
      id,
      code: `TBK-${now.getFullYear()}-${String(id).padStart(8, "0")}`,
      status: "PENDING",
      canCancel: true,
      property: {
        id: property.id,
        slug: property.slug,
        name: property.name,
        type: property.type,
        starRating: property.starRating,
        address: [property.address.street, property.address.district, property.address.city].join(", "),
        city: property.address.city,
        imageUrl: property.images[0]?.url ?? null,
        checkInTime: property.checkInTime,
        checkOutTime: property.checkOutTime,
      },
      roomType: { id: room.id, name: room.name },
      checkIn: request.checkIn,
      checkOut: request.checkOut,
      nights: nights.length,
      rooms: request.rooms,
      adults: request.adults,
      children: request.children,
      totalAmount: offer.price.totalAmount,
      expiresAt: new Date(now.getTime() + this.holdSeconds * 1000).toISOString(),
      createdAt: now.toISOString(),
      guest: { ...request.guest, phone: request.guest.phone.replace(/\s/g, "") },
      specialRequests: request.specialRequests ?? null,
      price: offer.price,
      cancellationPolicy: property.cancellationPolicy,
      confirmationMode: property.confirmationMode,
      cancellation: null,
      statusHistory: [{ status: "PENDING", actor: "CLIENT", reason: null, at: now.toISOString() }],
      serverTime: now.toISOString(),
    };
    this.bookings.unshift({ ownerId: client.id, booking, idempotencyKey, request: serialized });
    return { booking, created: true };
  }

  private fresh(booking: Booking): Booking {
    return { ...booking, serverTime: new Date().toISOString() };
  }

  private release(booking: Booking, by: "CLIENT" | "SYSTEM", reason: string) {
    for (const date of this.stayNights(booking.checkIn, booking.checkOut)) {
      const night = this.night(booking.roomType.id, date);
      if (night) night.held -= booking.rooms;
    }
    const at = new Date().toISOString();
    booking.status = "CANCELLED";
    booking.canCancel = false;
    booking.expiresAt = null;
    booking.cancellation = { by, reason, at };
    booking.statusHistory.push({ status: "CANCELLED", actor: by, reason, at });
  }

  expireHolds() {
    for (const { booking } of this.bookings) {
      if (booking.status === "PENDING" && booking.expiresAt && Date.parse(booking.expiresAt) <= Date.now()) {
        this.release(booking, "SYSTEM", "Hết thời gian giữ chỗ");
      }
    }
  }

  myBooking(id: number, client: Actor): Booking {
    this.expireHolds();
    const found = this.bookings.find((item) => item.booking.id === id && item.ownerId === client.id);
    if (!found) throw notFound();
    return found.booking;
  }

  getBooking(id: number, client: Actor): Booking {
    return this.fresh(this.myBooking(id, client));
  }

  // ---- Thanh toán ----

  /** Trả về mã đơn gửi sang cổng thanh toán. Mỗi mã là một lần trả. */
  startPayment(bookingId: number, client: Actor): { txnRef: string; payment: Payment; expiresAt: string } {
    const booking = this.myBooking(bookingId, client);
    if (booking.status === "CANCELLED" || booking.status === "REFUNDED") {
      throw new MockProblem(409, "BOOKING_NOT_PAYABLE", "Đặt phòng này đã hủy hoặc hết hạn giữ chỗ");
    }
    if (booking.status !== "PENDING") throw new MockProblem(409, "ALREADY_PAID", "Đặt phòng này đã được thanh toán");
    if (booking.confirmationMode === "MANUAL") {
      throw new MockProblem(409, "MANUAL_CONFIRMATION_UNSUPPORTED", "Chỗ nghỉ này hiện chưa thanh toán được");
    }
    const payment: Payment = this.findPayment(bookingId) ?? {
      id: this.nextId++,
      bookingId,
      amount: booking.price.totalAmount,
      status: "PENDING",
      lastAttempt: { method: "SIMULATOR", status: "PENDING", failureReason: null, createdAt: "" },
      refunds: [],
    };
    payment.lastAttempt = {
      method: "SIMULATOR",
      status: "PENDING",
      failureReason: null,
      createdAt: new Date().toISOString(),
    };
    const txnRef = `TB${this.nextId++}`;
    this.payments.set(txnRef, payment);
    return { txnRef, payment, expiresAt: booking.expiresAt! };
  }

  private findPayment(bookingId: number): Payment | undefined {
    return [...this.payments.values()].find((payment) => payment.bookingId === bookingId);
  }

  getPayment(bookingId: number, client: Actor): Payment {
    this.myBooking(bookingId, client);
    const payment = this.findPayment(bookingId);
    if (!payment) throw notFound();
    return payment;
  }

  /** Cổng thanh toán báo kết quả. Tiền về khi booking đã hủy thì hoàn lại. */
  settlePayment(txnRef: string, succeeded: boolean) {
    this.expireHolds();
    const payment = this.payments.get(txnRef);
    if (!payment || payment.status !== "PENDING") return;
    if (!succeeded) {
      payment.lastAttempt = { ...payment.lastAttempt, status: "FAILED", failureReason: "Thẻ của bạn bị ngân hàng từ chối" };
      return;
    }
    payment.lastAttempt = { ...payment.lastAttempt, status: "SUCCEEDED" };
    const { booking } = this.bookings.find((item) => item.booking.id === payment.bookingId)!;
    const at = new Date().toISOString();
    if (booking.status === "PENDING") {
      for (const date of this.stayNights(booking.checkIn, booking.checkOut)) {
        const night = this.night(booking.roomType.id, date);
        if (night) {
          night.held -= booking.rooms;
          night.booked += booking.rooms;
        }
      }
      payment.status = "COMPLETED";
      booking.status = "CONFIRMED";
      booking.canCancel = false;
      booking.expiresAt = null;
    } else {
      payment.status = "REFUNDED";
      payment.refunds.push({ amount: payment.amount, status: "SUCCEEDED", reason: "LATE_PAYMENT", createdAt: at });
      booking.status = "REFUNDED";
    }
    booking.statusHistory.push({ status: booking.status, actor: "SYSTEM", reason: null, at });
  }

  cancelBooking(id: number, client: Actor, reason: string): Booking {
    const booking = this.myBooking(id, client);
    if (booking.status !== "PENDING") {
      throw new MockProblem(409, "BOOKING_NOT_PENDING", "Đặt phòng này đã hủy hoặc đã hết hạn giữ chỗ");
    }
    this.release(booking, "CLIENT", reason);
    return this.fresh(booking);
  }

  listBookings(client: Actor, statuses: readonly string[] | null): BookingSummary[] {
    this.expireHolds();
    return this.bookings
      .filter((item) => item.ownerId === client.id && (!statuses || statuses.includes(item.booking.status)))
      .map(({ booking }) => {
        const { guest: _g, specialRequests: _s, price: _p, cancellationPolicy: _c, confirmationMode: _m, cancellation: _x, statusHistory: _h, serverTime: _t, ...summary } = booking;
        return summary;
      });
  }

  /** Khách khác lấy hết số phòng còn lại, để thử trường hợp hết phòng giữa chừng. */
  sellOut(roomTypeId: number) {
    for (const [key, night] of this.nights) {
      if (key.startsWith(`${roomTypeId}:`)) night.booked = night.total - night.held;
    }
  }

  // ---- Dữ liệu mẫu ----

  private seed() {
    const owner: Actor = { id: "00000000-0000-4000-8000-000000000003", name: "Công ty Lữ Hành Sông Hồng", permissions: [] };
    const photos = (seed: string) =>
      Array.from({ length: 6 }, (_, index) => ({
        url: `https://picsum.photos/seed/${seed}-${index}/1200/800`,
        caption: index === 0 ? "Mặt tiền" : `Không gian ${index}`,
      }));
    const base = {
      description:
        "Chỗ nghỉ nằm ở khu trung tâm, đi bộ vài phút tới các điểm tham quan và hàng quán. Phòng sáng, có cửa sổ, dọn mỗi ngày.\nNhân viên hỗ trợ nhận phòng cả ngày.",
      checkInTime: "14:00",
      checkOutTime: "12:00",
      houseRules: ["Không hút thuốc trong phòng", "Không mang thú cưng"],
      customAmenities: [],
    };
    const items: { id: number; input: PropertyInput; rooms: (RoomTypeInput & { id: number })[]; status: ManagedProperty["status"] }[] = [
      {
        id: 1,
        status: "APPROVED",
        input: {
          ...base,
          name: "The Grand Hà Nội",
          type: "HOTEL",
          starRating: 5,
          shortDescription: "Khách sạn 5 sao gần hồ Hoàn Kiếm",
          address: { street: "36 Hàng Mã", ward: "Hàng Mã", district: "Hoàn Kiếm", city: "Hà Nội" },
          latitude: 21.0365,
          longitude: 105.8482,
          images: photos("grand"),
          amenities: ["WIFI", "POOL", "BREAKFAST", "SPA"],
          cancellationPolicy: "FLEXIBLE",
          confirmationMode: "INSTANT",
        },
        rooms: [
          { id: 11, name: "Deluxe Room", bedType: "1 giường King", areaSqm: 25, maxAdults: 2, maxChildren: 1, totalRooms: 3, basePrice: 850_000, amenities: ["WIFI"], images: photos("deluxe").slice(0, 1) },
          { id: 12, name: "Suite Premier", bedType: "1 giường King và sofa", areaSqm: 45, maxAdults: 3, maxChildren: 2, totalRooms: 2, basePrice: 1_500_000, amenities: ["WIFI", "BREAKFAST"], images: photos("suite").slice(0, 1) },
        ],
      },
      {
        id: 2,
        status: "APPROVED",
        input: {
          ...base,
          name: "Hanoi Boutique Homestay",
          type: "HOMESTAY",
          shortDescription: "Homestay yên tĩnh bên Hồ Tây",
          address: { street: "12 Quảng An", ward: "Quảng An", district: "Tây Hồ", city: "Hà Nội" },
          latitude: 21.06,
          longitude: 105.82,
          images: photos("homestay"),
          amenities: ["WIFI", "PARKING"],
          cancellationPolicy: "MODERATE",
          confirmationMode: "MANUAL",
        },
        rooms: [{ id: 21, name: "Phòng vườn", bedType: "1 giường đôi", areaSqm: 18, maxAdults: 2, maxChildren: 1, totalRooms: 1, basePrice: 450_000, amenities: ["WIFI"], images: [] }],
      },
      {
        id: 3,
        status: "APPROVED",
        input: {
          ...base,
          name: "Sea View Resort Đà Nẵng",
          type: "RESORT",
          starRating: 4,
          shortDescription: "Resort sát biển Mỹ Khê",
          address: { street: "88 Võ Nguyên Giáp", ward: "Phước Mỹ", district: "Sơn Trà", city: "Đà Nẵng" },
          latitude: 16.06,
          longitude: 108.24,
          images: photos("seaview"),
          amenities: ["WIFI", "POOL", "GYM"],
          cancellationPolicy: "STRICT",
          confirmationMode: "INSTANT",
        },
        rooms: [{ id: 31, name: "Ocean Suite", bedType: "2 giường đôi", areaSqm: 40, maxAdults: 4, maxChildren: 2, totalRooms: 5, basePrice: 1_200_000, amenities: ["WIFI"], images: photos("ocean").slice(0, 1) }],
      },
      {
        id: 4,
        status: "PENDING_REVIEW",
        input: {
          ...base,
          name: "Villa Sunset Mũi Né",
          type: "VILLA",
          shortDescription: "Villa riêng tư ngắm hoàng hôn",
          address: { street: "5 Nguyễn Đình Chiểu", ward: "Hàm Tiến", district: "Phan Thiết", city: "Bình Thuận" },
          latitude: 10.95,
          longitude: 108.23,
          images: photos("sunset"),
          amenities: ["WIFI", "POOL"],
          cancellationPolicy: "NON_REFUNDABLE",
          confirmationMode: "MANUAL",
        },
        rooms: [{ id: 41, name: "Nguyên căn", bedType: "3 giường đôi", areaSqm: 180, maxAdults: 8, maxChildren: 4, totalRooms: 1, basePrice: 2_500_000, amenities: ["WIFI"], images: [] }],
      },
    ];

    const today = todayInVietnam();
    for (const item of items.toReversed()) {
      const property = this.createProperty(item.input, owner);
      property.id = item.id;
      property.status = item.status;
      if (item.status === "PENDING_REVIEW") property.submittedAt = new Date().toISOString();
      for (const { id, ...input } of item.rooms) {
        const room = this.saveRoomType(property, input);
        room.id = id;
        this.setNights(room, Array.from({ length: 90 }, (_, index) => addDays(today, index)), {});
      }
    }
  }
}
