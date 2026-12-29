// Sinh tự động từ docs/contracts/booking.yaml bằng `pnpm gen:api`. Không sửa tay.
export interface paths {
    "/api/v1/availability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Phòng còn và giá của các property cho một kỳ lưu trú
         * @description Dùng cho cả thẻ kết quả tìm kiếm và trang chi tiết. Đọc thẳng database, không cache.
         *     Property không tồn tại hoặc chưa duyệt bị bỏ khỏi kết quả.
         */
        get: operations["getAvailability"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/room-types/{roomTypeId}/calendar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lịch giá công khai */
        get: operations["getPublicCalendar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Booking của tôi, mới tạo đứng trước */
        get: operations["listMyBookings"];
        put?: never;
        /**
         * Tạo booking PENDING và giữ chỗ 15 phút (quyền `booking:create`)
         * @description Khách điền thông tin xong mới gọi; đồng hồ giữ chỗ chạy từ lúc này.
         *
         *     - `Idempotency-Key`: tạo một lần cho mỗi lần checkout, giữ nguyên khi gửi lại. Gửi lại đúng nội dung trả
         *       200 kèm booking đã tạo (kể cả khi booking đó đã hủy). Cùng key mà khác nội dung trả 422.
         *       Lần trước trả lỗi thì key chưa bị dùng, gửi lại được.
         *     - Mỗi khách chỉ giữ một booking PENDING còn hạn cho cùng loại phòng, cùng ngày nhận và trả, kể cả khi
         *       khác key (mở hai tab). Cần nhiều phòng thì tăng `rooms`.
         *     - `expectedTotalAmount`: tổng tiền khách đang thấy. Nếu gửi và giá đã đổi, trả 409 `PRICE_CHANGED`, không giữ chỗ.
         */
        post: operations["createBooking"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/bookings/{bookingId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["BookingId"];
            };
            cookie?: never;
        };
        /** Chi tiết booking của tôi */
        get: operations["getMyBooking"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/bookings/{bookingId}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["BookingId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Hủy booking đang PENDING và nhả phòng
         * @description Booking PENDING chưa ghi nhận tiền. Khách đang trả dở mà hủy thì tiền về sau được hoàn 100%, xem
         *     `payment.yaml`. Hủy booking đã thanh toán, kèm API xem trước số tiền hoàn, chưa có.
         */
        post: operations["cancelBooking"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/supplier/room-types/{roomTypeId}/inventory": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                roomTypeId: components["parameters"]["RoomTypeId"];
            };
            cookie?: never;
        };
        /** Lịch tồn phòng và giá của loại phòng mình sở hữu (quyền `inventory:write`) */
        get: operations["getInventory"];
        /**
         * Mở bán, đặt giá, đặt số phòng, chặn hoặc bỏ chặn theo khoảng ngày
         * @description Áp dụng cho mọi ngày từ `from` đến hết `to`, hoặc chỉ các thứ trong `daysOfWeek`. Field bỏ trống thì giữ
         *     nguyên. Đêm chưa mở bán sẽ được mở với giá trị gửi lên; field nào thiếu lấy `basePrice`, `totalRooms`
         *     của loại phòng. Tất cả các đêm cùng thành công hoặc cùng thất bại. Không đổi giá của booking đã tạo.
         */
        put: operations["updateInventory"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /**
         * @description PENDING_SUPPLIER, CHECKED_IN, CHECKED_OUT và NO_SHOW chưa phát sinh.
         * @enum {string}
         */
        BookingStatus: "PENDING" | "PENDING_SUPPLIER" | "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW" | "REFUNDED";
        NightlyPrice: {
            /** Format: date */
            date: string;
            /**
             * Format: int64
             * @description Giá một phòng một đêm
             */
            price: number;
        };
        /**
         * @description `subtotal` = tổng giá các đêm × số phòng. `taxAmount` = 10% `subtotal`. `serviceFee` theo bậc của
         *     `subtotal`: dưới 1.000.000 là 50.000; đến 5.000.000 là 5%; trên đó là 3%, tối đa 500.000.
         *     `totalAmount` = `subtotal` + `taxAmount` + `serviceFee` - `discountAmount`.
         */
        PriceBreakdown: {
            nightlyPrices: components["schemas"]["NightlyPrice"][];
            /** Format: int64 */
            averageNightlyPrice: number;
            /** Format: int64 */
            subtotal: number;
            /** Format: int64 */
            taxAmount: number;
            /** Format: int64 */
            serviceFee: number;
            /**
             * Format: int64
             * @description Luôn là 0 cho đến khi có coupon
             */
            discountAmount: number;
            /** Format: int64 */
            totalAmount: number;
        };
        PropertyAvailability: {
            /** Format: int64 */
            propertyId: number;
            roomTypes: components["schemas"]["RoomTypeAvailability"][];
        };
        RoomTypeAvailability: {
            /** Format: int64 */
            roomTypeId: number;
            /** @description Số phòng còn ở đêm ít phòng nhất */
            availableRooms: number;
            bookable: boolean;
            /**
             * @description Lý do khi `bookable` là false
             * @enum {string|null}
             */
            reason: "NOT_ENOUGH_ROOMS" | "CAPACITY_EXCEEDED" | null;
            /** @description null khi có đêm chưa mở bán */
            price: components["schemas"]["PriceBreakdown"] | null;
        };
        PublicCalendar: {
            /** Format: int64 */
            roomTypeId: number;
            days: components["schemas"]["PublicCalendarDay"][];
        };
        PublicCalendarDay: {
            /** Format: date */
            date: string;
            /** @enum {string} */
            status: "AVAILABLE" | "SOLD_OUT" | "BLOCKED" | "NOT_OPEN";
            /** Format: int64 */
            price: number | null;
            availableRooms: number;
        };
        Guest: {
            fullName: string;
            /** Format: email */
            email: string;
            /**
             * @description Số Việt Nam 0xxxxxxxxx hoặc quốc tế +xxxxxxxx; cho phép dấu cách. Trả về đã bỏ dấu cách.
             * @example 0912 345 678
             */
            phone: string;
        };
        CreateBookingRequest: {
            /** Format: int64 */
            roomTypeId: number;
            /**
             * Format: date
             * @description Từ hôm nay trở đi
             */
            checkIn: string;
            /**
             * Format: date
             * @description Sau `checkIn`; tối đa 30 đêm
             */
            checkOut: string;
            rooms: number;
            adults: number;
            children: number;
            guest: components["schemas"]["Guest"];
            specialRequests?: string | null;
            /** Format: int64 */
            expectedTotalAmount?: number | null;
        };
        /** @description Snapshot tại thời điểm đặt */
        BookingProperty: {
            /** Format: int64 */
            id: number;
            slug: string;
            name: string;
            /** @enum {string} */
            type: "HOTEL" | "HOMESTAY" | "VILLA" | "RESORT" | "APARTMENT";
            starRating: number | null;
            /** @example 36 Hàng Mã, Hoàn Kiếm, Hà Nội */
            address: string;
            city: string;
            imageUrl: string | null;
            checkInTime: string;
            checkOutTime: string;
        };
        BookingSummary: {
            /** Format: int64 */
            id: number;
            /** @example TBK-2027-00045231 */
            code: string;
            status: components["schemas"]["BookingStatus"];
            canCancel: boolean;
            property: components["schemas"]["BookingProperty"];
            roomType: {
                /** Format: int64 */
                id: number;
                name: string;
            };
            /** Format: date */
            checkIn: string;
            /** Format: date */
            checkOut: string;
            nights: number;
            rooms: number;
            adults: number;
            children: number;
            /** Format: int64 */
            totalAmount: number;
            /**
             * Format: date-time
             * @description Hạn giữ chỗ, chỉ có khi PENDING. Phòng được nhả sau hạn khoảng 2 phút, để chờ kết quả của khách trả
             *     tiền sát giờ; trong lúc đó booking vẫn PENDING và có thể chuyển sang CONFIRMED.
             */
            expiresAt: string | null;
            /** Format: date-time */
            createdAt: string;
        };
        BookingList: {
            items: components["schemas"]["BookingSummary"][];
            nextCursor: string | null;
        };
        Booking: components["schemas"]["BookingSummary"] & {
            guest: components["schemas"]["Guest"];
            specialRequests: string | null;
            price: components["schemas"]["PriceBreakdown"];
            /** @enum {string} */
            cancellationPolicy: "FLEXIBLE" | "MODERATE" | "STRICT" | "NON_REFUNDABLE";
            /** @enum {string} */
            confirmationMode: "INSTANT" | "MANUAL";
            cancellation: components["schemas"]["Cancellation"] | null;
            statusHistory: components["schemas"]["BookingStatusChange"][];
            /**
             * Format: date-time
             * @description Giờ server lúc trả lời; dùng để bù lệch đồng hồ khi đếm ngược
             */
            serverTime: string;
        };
        Cancellation: {
            /**
             * @description SYSTEM là hết hạn giữ chỗ
             * @enum {string}
             */
            by: "CLIENT" | "SYSTEM";
            reason: string;
            /** Format: date-time */
            at: string;
        };
        BookingStatusChange: {
            status: components["schemas"]["BookingStatus"];
            /** @enum {string} */
            actor: "CLIENT" | "SYSTEM";
            reason: string | null;
            /** Format: date-time */
            at: string;
        };
        SupplierInventory: {
            /** Format: int64 */
            roomTypeId: number;
            /** Format: int64 */
            propertyId: number;
            roomTypeName: string;
            /** Format: int64 */
            basePrice: number;
            totalRooms: number;
            /** @description Đủ mọi ngày trong khoảng theo thứ tự ngày */
            days: components["schemas"]["InventoryDay"][];
        };
        InventoryDay: {
            /** Format: date */
            date: string;
            /** @description false là chưa mở bán; khi đó price là null và các số là 0 */
            open: boolean;
            blocked: boolean;
            blockReason: string | null;
            /** Format: int64 */
            price: number | null;
            total: number;
            /** @description Đang giữ chỗ, chưa trả tiền */
            held: number;
            /** @description Đã trả tiền */
            booked: number;
            /** @description total - held - booked, hoặc 0 khi bị chặn */
            available: number;
        };
        /** @description Cần ít nhất một trong `price`, `totalRooms`, `blocked`. */
        UpdateInventoryRequest: {
            /**
             * Format: date
             * @description Từ hôm nay trở đi
             */
            from: string;
            /**
             * Format: date
             * @description Tối đa 366 ngày tính cả hai đầu
             */
            to: string;
            /** @description Bỏ trống là mọi ngày */
            daysOfWeek?: ("MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY")[] | null;
            /** Format: int64 */
            price?: number | null;
            totalRooms?: number | null;
            blocked?: boolean | null;
            /** @description Chỉ dùng khi `blocked: true` */
            blockReason?: string | null;
        };
        Problem: {
            type?: string;
            title: string;
            status: number;
            code: string;
            /** @description Câu tiếng Việt, hiển thị được cho người dùng */
            detail: string;
            instance?: string;
            traceId?: string;
            errors?: {
                field: string;
                message: string;
            }[];
            unavailableDates?: string[];
            /** Format: int64 */
            currentTotalAmount?: number;
            /** Format: int64 */
            bookingId?: number;
        };
    };
    responses: {
        /** @description `VALIDATION_ERROR` */
        ValidationError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `NOT_FOUND` */
        NotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
    };
    parameters: {
        RoomTypeId: number;
        BookingId: number;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getAvailability: {
        parameters: {
            query: {
                /** @description Cách nhau dấu phẩy hoặc lặp lại, tối đa 50 */
                propertyIds: number[];
                checkIn: string;
                checkOut: string;
                rooms?: number;
                adults?: number;
                children?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example [
                     *       {
                     *         "propertyId": 1,
                     *         "roomTypes": [
                     *           {
                     *             "roomTypeId": 11,
                     *             "availableRooms": 3,
                     *             "bookable": true,
                     *             "reason": null,
                     *             "price": {
                     *               "nightlyPrices": [
                     *                 {
                     *                   "date": "2027-01-20",
                     *                   "price": 850000
                     *                 },
                     *                 {
                     *                   "date": "2027-01-21",
                     *                   "price": 850000
                     *                 },
                     *                 {
                     *                   "date": "2027-01-22",
                     *                   "price": 850000
                     *                 }
                     *               ],
                     *               "averageNightlyPrice": 850000,
                     *               "subtotal": 2550000,
                     *               "taxAmount": 255000,
                     *               "serviceFee": 127500,
                     *               "discountAmount": 0,
                     *               "totalAmount": 2932500
                     *             }
                     *           }
                     *         ]
                     *       }
                     *     ]
                     */
                    "application/json": components["schemas"]["PropertyAvailability"][];
                };
            };
            400: components["responses"]["ValidationError"];
        };
    };
    getPublicCalendar: {
        parameters: {
            query: {
                from: string;
                /** @description Tối đa 100 ngày tính cả hai đầu */
                to: string;
            };
            header?: never;
            path: {
                roomTypeId: components["parameters"]["RoomTypeId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Đủ mọi ngày trong khoảng, theo thứ tự ngày */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "roomTypeId": 11,
                     *       "days": [
                     *         {
                     *           "date": "2027-01-20",
                     *           "status": "AVAILABLE",
                     *           "price": 850000,
                     *           "availableRooms": 3
                     *         },
                     *         {
                     *           "date": "2027-01-21",
                     *           "status": "SOLD_OUT",
                     *           "price": 850000,
                     *           "availableRooms": 0
                     *         },
                     *         {
                     *           "date": "2027-01-22",
                     *           "status": "NOT_OPEN",
                     *           "price": null,
                     *           "availableRooms": 0
                     *         }
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["PublicCalendar"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
        };
    };
    listMyBookings: {
        parameters: {
            query?: {
                /**
                 * @description Tab ở trang "Đặt phòng của tôi". Bỏ trống là tất cả.
                 *     UPCOMING: PENDING, PENDING_SUPPLIER, CONFIRMED. STAYING: CHECKED_IN.
                 *     PAST: CHECKED_OUT, NO_SHOW. CANCELLED: CANCELLED, REFUNDED.
                 */
                group?: "UPCOMING" | "STAYING" | "PAST" | "CANCELLED";
                cursor?: string;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BookingList"];
                };
            };
            400: components["responses"]["ValidationError"];
        };
    };
    createBooking: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "roomTypeId": 11,
                 *       "checkIn": "2027-01-20",
                 *       "checkOut": "2027-01-23",
                 *       "rooms": 1,
                 *       "adults": 2,
                 *       "children": 0,
                 *       "guest": {
                 *         "fullName": "Nguyễn Văn A",
                 *         "email": "nguyenvana@example.com",
                 *         "phone": "0912 345 678"
                 *       },
                 *       "specialRequests": "Phòng tầng cao nếu có",
                 *       "expectedTotalAmount": 2932500
                 *     }
                 */
                "application/json": components["schemas"]["CreateBookingRequest"];
            };
        };
        responses: {
            /** @description Gửi trùng Idempotency-Key, trả booking đã tạo trước đó */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Booking"];
                };
            };
            /** @description Đã giữ chỗ */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Booking"];
                };
            };
            400: components["responses"]["ValidationError"];
            /** @description `NOT_FOUND`: loại phòng không tồn tại, ngừng bán hoặc property chưa mở */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /**
             * @description - `ROOM_UNAVAILABLE`: hết phòng, bị chặn hoặc chưa mở bán; `unavailableDates` liệt kê các đêm đó
             *     - `PRICE_CHANGED`: giá khác `expectedTotalAmount`; `currentTotalAmount` là tổng mới
             *     - `BOOKING_ALREADY_HELD`: khách đang giữ đúng loại phòng và ngày này; `bookingId` là booking đó
             */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "title": "Conflict",
                     *       "status": 409,
                     *       "code": "ROOM_UNAVAILABLE",
                     *       "detail": "Phòng vừa hết trong khoảng ngày bạn chọn",
                     *       "unavailableDates": [
                     *         "2027-01-21"
                     *       ]
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description `IDEMPOTENCY_KEY_REUSED` hoặc `CAPACITY_EXCEEDED` (số khách vượt sức chứa) */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description `RESOURCE_BUSY`: quá nhiều người cùng đặt phòng này; gửi lại với cùng Idempotency-Key sau `Retry-After` */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getMyBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["BookingId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Booking"];
                };
            };
            404: components["responses"]["NotFound"];
        };
    };
    cancelBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["BookingId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    reason: string;
                };
            };
        };
        responses: {
            /** @description Đã hủy */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Booking"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
            /** @description `BOOKING_NOT_PENDING`: booking đã hủy, hết hạn hoặc không còn PENDING */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getInventory: {
        parameters: {
            query: {
                from: string;
                /** @description Tối đa 100 ngày tính cả hai đầu */
                to: string;
            };
            header?: never;
            path: {
                roomTypeId: components["parameters"]["RoomTypeId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SupplierInventory"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
        };
    };
    updateInventory: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                roomTypeId: components["parameters"]["RoomTypeId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "from": "2027-01-25",
                 *       "to": "2027-02-02",
                 *       "price": 1500000
                 *     }
                 */
                "application/json": components["schemas"]["UpdateInventoryRequest"];
            };
        };
        responses: {
            /** @description Lịch của khoảng `from` - `to` sau khi lưu */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SupplierInventory"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
            /** @description `INVENTORY_BELOW_BOOKED`: `totalRooms` nhỏ hơn số phòng đã giữ hoặc đã đặt của một đêm */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description `TOTAL_EXCEEDS_ROOMS`: `totalRooms` lớn hơn số phòng thực tế của loại phòng */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description `RESOURCE_BUSY` */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
}
