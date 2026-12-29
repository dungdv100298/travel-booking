import type { components as BookingComponents, paths as BookingPaths } from "./booking.gen";
import type { components as CatalogComponents, paths as CatalogPaths } from "./catalog.gen";
import type { components as PaymentComponents, paths as PaymentPaths } from "./payment.gen";

export type ApiPaths = CatalogPaths & BookingPaths & PaymentPaths;

type Catalog = CatalogComponents["schemas"];
type BookingApi = BookingComponents["schemas"];
type PaymentApi = PaymentComponents["schemas"];

export type PropertyType = Catalog["PropertyType"];
export type PropertyStatus = Catalog["PropertyStatus"];
export type CancellationPolicy = Catalog["CancellationPolicy"];
export type ConfirmationMode = Catalog["ConfirmationMode"];
export type Amenity = Catalog["Amenity"];
export type Image = Catalog["Image"];
export type Address = Catalog["Address"];
export type Location = Catalog["Location"];
export type PropertySummary = Catalog["PropertySummary"];
export type PropertySearchPage = Catalog["PropertySearchPage"];
export type PropertyDetail = Catalog["PropertyDetail"];
export type RoomType = Catalog["RoomType"];
export type PropertyInput = Catalog["PropertyInput"];
export type RoomTypeInput = Catalog["RoomTypeInput"];
export type ManagedProperty = Catalog["ManagedProperty"];
export type ManagedPropertySummary = Catalog["ManagedPropertySummary"];
export type ManagedPropertyList = Catalog["ManagedPropertyList"];
export type ManagedRoomType = Catalog["ManagedRoomType"];

export type BookingStatus = BookingApi["BookingStatus"];
export type Booking = BookingApi["Booking"];
export type BookingSummary = BookingApi["BookingSummary"];
export type BookingList = BookingApi["BookingList"];
export type CreateBookingRequest = BookingApi["CreateBookingRequest"];
export type PriceBreakdown = BookingApi["PriceBreakdown"];
export type PropertyAvailability = BookingApi["PropertyAvailability"];
export type RoomTypeAvailability = BookingApi["RoomTypeAvailability"];
export type PublicCalendarDay = BookingApi["PublicCalendarDay"];
export type SupplierInventory = BookingApi["SupplierInventory"];
export type InventoryDay = BookingApi["InventoryDay"];
export type UpdateInventoryRequest = BookingApi["UpdateInventoryRequest"];
export type Payment = PaymentApi["Payment"];
export type PaymentMethod = PaymentApi["PaymentMethod"];
export type PaymentRedirect = PaymentApi["PaymentRedirect"];
export type CreatePaymentRequest = PaymentApi["CreatePaymentRequest"];
/** Bản của booking.yaml có thêm `unavailableDates`, `currentTotalAmount` và `bookingId`. */
export type Problem = BookingApi["Problem"];

export type SearchQuery = NonNullable<ApiPaths["/api/v1/properties"]["get"]["parameters"]["query"]>;
export type BookingGroup = NonNullable<
  NonNullable<ApiPaths["/api/v1/bookings"]["get"]["parameters"]["query"]>["group"]
>;
export type DayOfWeek = NonNullable<UpdateInventoryRequest["daysOfWeek"]>[number];
