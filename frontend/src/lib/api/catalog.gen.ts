// Sinh tự động từ docs/contracts/catalog.yaml bằng `pnpm gen:api`. Không sửa tay.
export interface paths {
    "/api/v1/properties": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Danh sách property đã duyệt
         * @description Kết quả có thể cũ tối đa khoảng 60 giây do cache. Tồn phòng và giá theo ngày lấy ở booking-service.
         *
         *     `city` và `q` khớp không phân biệt hoa thường, dấu và gạch nối: `Hà Nội`, `ha noi`, `ha-noi` cho cùng kết quả.
         *     Chưa lọc theo phòng trống. Để hiện giá và phòng còn theo ngày, gọi `GET /api/v1/availability`
         *     (booking.yaml) một lần với các ID trong trang.
         */
        get: operations["searchProperties"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/properties/{idOrSlug}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Chi tiết property đã duyệt, kèm loại phòng đang hoạt động */
        get: operations["getProperty"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/locations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Gợi ý thành phố có property đã duyệt (không dấu cũng khớp) */
        get: operations["suggestLocations"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/amenities": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Danh mục tiện nghi */
        get: operations["listAmenities"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/supplier/properties": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Property của supplier đang đăng nhập (quyền `property:write`) */
        get: operations["listMyProperties"];
        put?: never;
        /** Tạo property ở trạng thái DRAFT (quyền `property:write`) */
        post: operations["createProperty"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/supplier/properties/{propertyId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        /** Chi tiết property của mình, kèm mọi loại phòng */
        get: operations["getMyProperty"];
        /**
         * Sửa property (ghi đè toàn bộ)
         * @description Gửi `version` đã đọc. Nếu property đang APPROVED mà đổi tên, địa chỉ hoặc tọa độ thì trạng thái
         *     chuyển về PENDING_REVIEW và tạm ẩn khỏi trang công khai đến khi được duyệt lại.
         */
        put: operations["updateProperty"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/supplier/properties/{propertyId}/submit": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Gửi duyệt (DRAFT hoặc REJECTED sang PENDING_REVIEW)
         * @description Điều kiện: ít nhất 5 ảnh, mô tả từ 100 ký tự, có tọa độ, có ít nhất một loại phòng đang hoạt động.
         *     Thiếu điều kiện trả 422 `PROPERTY_INCOMPLETE`; `errors[].field` là một trong
         *     `images`, `description`, `location`, `roomTypes`.
         */
        post: operations["submitProperty"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/supplier/properties/{propertyId}/room-types": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Thêm loại phòng
         * @description Loại phòng mới chưa mở bán đêm nào; mở bằng `PUT /api/v1/supplier/room-types/{roomTypeId}/inventory`
         *     (booking.yaml). Endpoint đó đồng bộ qua event nên có thể trả 404 trong khoảng 1-2 giây đầu.
         */
        post: operations["createRoomType"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/supplier/properties/{propertyId}/room-types/{roomTypeId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
                roomTypeId: number;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Sửa loại phòng (ghi đè toàn bộ)
         * @description Không xóa loại phòng; đặt `active: false` để ngừng bán. Đổi `basePrice` hoặc `totalRooms`
         *     không làm đổi các đêm đã mở bán; các đêm đó sửa ở lịch giá.
         */
        put: operations["updateRoomType"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/properties": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Hàng đợi duyệt (quyền `property:review`) */
        get: operations["listPropertiesForReview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/properties/{propertyId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        /** Chi tiết để duyệt (quyền `property:review`) */
        get: operations["getPropertyForReview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/properties/{propertyId}/approve": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Duyệt property (quyền `property:review`)
         * @description Gửi `version` đang xem. Supplier vừa sửa thì trả 409 `VERSION_CONFLICT` để tải lại.
         */
        post: operations["approveProperty"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/properties/{propertyId}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Từ chối property (quyền `property:review`) */
        post: operations["rejectProperty"];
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
        /** @enum {string} */
        PropertyType: "HOTEL" | "HOMESTAY" | "VILLA" | "RESORT" | "APARTMENT";
        /** @enum {string} */
        PropertyStatus: "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
        /**
         * @description Tương ứng Linh hoạt, Vừa phải, Nghiêm ngặt, Không hoàn tiền (mục 2.1 business rules)
         * @enum {string}
         */
        CancellationPolicy: "FLEXIBLE" | "MODERATE" | "STRICT" | "NON_REFUNDABLE";
        /**
         * @description INSTANT là xác nhận tức thì, MANUAL là chờ supplier xác nhận
         * @enum {string}
         */
        ConfirmationMode: "INSTANT" | "MANUAL";
        Address: {
            street: string;
            ward?: string | null;
            district: string;
            city: string;
        };
        Image: {
            /**
             * Format: uri
             * @description Chỉ nhận https. Đợt này gửi URL, chưa có upload.
             */
            url: string;
            /** @description Dùng làm alt */
            caption?: string | null;
        };
        Location: {
            city: string;
            citySlug: string;
            propertyCount: number;
        };
        Amenity: {
            code: string;
            name: string;
        };
        PropertySummary: {
            /** Format: int64 */
            id: number;
            slug: string;
            name: string;
            type: components["schemas"]["PropertyType"];
            starRating: number | null;
            shortDescription: string;
            address: components["schemas"]["Address"];
            latitude: number | null;
            longitude: number | null;
            /** @description Ảnh đầu tiên là ảnh bìa */
            images: components["schemas"]["Image"][];
            amenities: components["schemas"]["Amenity"][];
            cancellationPolicy: components["schemas"]["CancellationPolicy"];
            confirmationMode: components["schemas"]["ConfirmationMode"];
            /**
             * Format: int64
             * @description Giá gốc thấp nhất mỗi đêm của các loại phòng đang hoạt động, chưa gồm thuế và phí
             */
            priceFrom: number | null;
        };
        PropertySearchPage: {
            items: components["schemas"]["PropertySummary"][];
            page: number;
            size: number;
            /** Format: int64 */
            totalItems: number;
            totalPages: number;
        };
        RoomType: {
            /** Format: int64 */
            id: number;
            name: string;
            description: string;
            areaSqm: number | null;
            bedType: string;
            maxAdults: number;
            maxChildren: number;
            amenities: components["schemas"]["Amenity"][];
            images: components["schemas"]["Image"][];
            /**
             * Format: int64
             * @description Giá gốc mỗi đêm, chưa gồm thuế và phí
             */
            basePrice: number;
        };
        PropertyDetail: components["schemas"]["PropertySummary"] & {
            /** @description Văn bản thuần, xuống dòng bằng \n; không phải HTML */
            description: string;
            customAmenities: string[];
            /** @example 14:00 */
            checkInTime: string;
            /** @example 12:00 */
            checkOutTime: string;
            houseRules: string[];
            roomTypes: components["schemas"]["RoomType"][];
            /** Format: date-time */
            updatedAt: string;
        };
        VersionInput: {
            /** Format: int64 */
            version: number;
        };
        PropertyInput: {
            name: string;
            type: components["schemas"]["PropertyType"];
            starRating?: number | null;
            shortDescription: string;
            /** @description Bản nháp được để ngắn; gửi duyệt cần từ 100 ký tự */
            description: string;
            address: components["schemas"]["Address"];
            latitude?: number | null;
            longitude?: number | null;
            images?: components["schemas"]["Image"][];
            /** @description Mã lấy từ `/api/v1/amenities` */
            amenities?: string[];
            customAmenities?: string[];
            checkInTime: string;
            checkOutTime: string;
            cancellationPolicy: components["schemas"]["CancellationPolicy"];
            confirmationMode: components["schemas"]["ConfirmationMode"];
            houseRules?: string[];
        };
        RoomTypeInput: {
            name: string;
            description?: string;
            areaSqm?: number | null;
            /** @example 1 giường King */
            bedType: string;
            maxAdults: number;
            maxChildren: number;
            amenities?: string[];
            images?: components["schemas"]["Image"][];
            totalRooms: number;
            /** Format: int64 */
            basePrice: number;
            /** @description Mặc định true */
            active?: boolean;
        };
        ManagedRoomType: components["schemas"]["RoomType"] & {
            totalRooms: number;
            active: boolean;
            /** Format: int64 */
            version: number;
        };
        ManagedPropertySummary: components["schemas"]["PropertySummary"] & {
            /** Format: uuid */
            supplierId: string;
            supplierName: string;
            status: components["schemas"]["PropertyStatus"];
            roomTypeCount: number;
            rejectionReason: string | null;
            /** Format: date-time */
            submittedAt: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: int64 */
            version: number;
        };
        ManagedPropertyList: {
            items: components["schemas"]["ManagedPropertySummary"][];
            nextCursor: string | null;
        };
        ManagedProperty: components["schemas"]["ManagedPropertySummary"] & {
            description: string;
            customAmenities: string[];
            checkInTime: string;
            checkOutTime: string;
            houseRules: string[];
            roomTypes: components["schemas"]["ManagedRoomType"][];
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
                /** @example address.city */
                field: string;
                message: string;
            }[];
        };
    };
    responses: {
        /** @description `VALIDATION_ERROR` */
        ValidationError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "title": "Bad Request",
                 *       "status": 400,
                 *       "code": "VALIDATION_ERROR",
                 *       "detail": "Dữ liệu không hợp lệ",
                 *       "errors": [
                 *         {
                 *           "field": "name",
                 *           "message": "Không được để trống"
                 *         }
                 *       ]
                 *     }
                 */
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
        /** @description `VERSION_CONFLICT`: dữ liệu đã bị người khác sửa, tải lại rồi sửa tiếp */
        VersionConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `INVALID_STATUS` (trạng thái không cho phép, ví dụ người khác đã xử lý) hoặc `VERSION_CONFLICT` */
        InvalidStatus: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
    };
    parameters: {
        PropertyId: number;
        /** @description Giá trị `nextCursor` của trang trước */
        Cursor: string;
        Limit: number;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    searchProperties: {
        parameters: {
            query?: {
                /** @example ha-noi */
                city?: string;
                /** @description Tìm trong tên và địa chỉ */
                q?: string;
                /** @description Lặp lại để chọn nhiều */
                type?: components["schemas"]["PropertyType"][];
                /** @description Lặp lại để chọn nhiều */
                starRating?: number[];
                /** @description Mã tiện nghi; property phải có đủ mọi mã */
                amenities?: string[];
                cancellationPolicy?: components["schemas"]["CancellationPolicy"][];
                /** @description So với `priceFrom` */
                minPrice?: number;
                /** @description So với `priceFrom` */
                maxPrice?: number;
                sort?: "RECOMMENDED" | "PRICE_ASC" | "PRICE_DESC";
                /** @description Bắt đầu từ 1 */
                page?: number;
                size?: number;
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
                     * @example {
                     *       "items": [
                     *         {
                     *           "id": 1,
                     *           "slug": "the-grand-ha-noi",
                     *           "name": "The Grand Hà Nội",
                     *           "type": "HOTEL",
                     *           "starRating": 5,
                     *           "shortDescription": "Khách sạn 5 sao boutique với view hồ Hoàn Kiếm",
                     *           "address": {
                     *             "street": "36 Hàng Mã",
                     *             "ward": "Hàng Mã",
                     *             "district": "Hoàn Kiếm",
                     *             "city": "Hà Nội"
                     *           },
                     *           "latitude": 21.0365,
                     *           "longitude": 105.8482,
                     *           "images": [
                     *             {
                     *               "url": "https://picsum.photos/seed/grand-1/1200/800",
                     *               "caption": "Mặt tiền"
                     *             }
                     *           ],
                     *           "amenities": [
                     *             {
                     *               "code": "WIFI",
                     *               "name": "Wifi miễn phí"
                     *             },
                     *             {
                     *               "code": "POOL",
                     *               "name": "Hồ bơi"
                     *             }
                     *           ],
                     *           "cancellationPolicy": "FLEXIBLE",
                     *           "confirmationMode": "INSTANT",
                     *           "priceFrom": 850000
                     *         }
                     *       ],
                     *       "page": 1,
                     *       "size": 20,
                     *       "totalItems": 1,
                     *       "totalPages": 1
                     *     }
                     */
                    "application/json": components["schemas"]["PropertySearchPage"];
                };
            };
            400: components["responses"]["ValidationError"];
        };
    };
    getProperty: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @example the-grand-ha-noi */
                idOrSlug: string;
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
                    "application/json": components["schemas"]["PropertyDetail"];
                };
            };
            404: components["responses"]["NotFound"];
        };
    };
    suggestLocations: {
        parameters: {
            query?: {
                /** @description Bỏ trống để lấy các thành phố nhiều property nhất */
                q?: string;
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
                    /**
                     * @example [
                     *       {
                     *         "city": "Hà Nội",
                     *         "citySlug": "ha-noi",
                     *         "propertyCount": 3
                     *       }
                     *     ]
                     */
                    "application/json": components["schemas"]["Location"][];
                };
            };
            400: components["responses"]["ValidationError"];
        };
    };
    listAmenities: {
        parameters: {
            query?: never;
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
                     *         "code": "WIFI",
                     *         "name": "Wifi miễn phí"
                     *       },
                     *       {
                     *         "code": "POOL",
                     *         "name": "Hồ bơi"
                     *       }
                     *     ]
                     */
                    "application/json": components["schemas"]["Amenity"][];
                };
            };
        };
    };
    listMyProperties: {
        parameters: {
            query?: {
                status?: components["schemas"]["PropertyStatus"];
                /** @description Giá trị `nextCursor` của trang trước */
                cursor?: components["parameters"]["Cursor"];
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK, mới tạo đứng trước */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedPropertyList"];
                };
            };
            400: components["responses"]["ValidationError"];
        };
    };
    createProperty: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PropertyInput"];
            };
        };
        responses: {
            /** @description Đã tạo */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedProperty"];
                };
            };
            400: components["responses"]["ValidationError"];
        };
    };
    getMyProperty: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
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
                    "application/json": components["schemas"]["ManagedProperty"];
                };
            };
            404: components["responses"]["NotFound"];
        };
    };
    updateProperty: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PropertyInput"] & components["schemas"]["VersionInput"];
            };
        };
        responses: {
            /** @description Đã lưu */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedProperty"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["VersionConflict"];
            /** @description `PROPERTY_INCOMPLETE`: property đang chờ duyệt hoặc đã duyệt phải luôn đủ điều kiện gửi duyệt */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    submitProperty: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Đã gửi */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedProperty"];
                };
            };
            404: components["responses"]["NotFound"];
            409: components["responses"]["InvalidStatus"];
            /** @description `PROPERTY_INCOMPLETE` */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "title": "Unprocessable Content",
                     *       "status": 422,
                     *       "code": "PROPERTY_INCOMPLETE",
                     *       "detail": "Property chưa đủ thông tin để gửi duyệt",
                     *       "errors": [
                     *         {
                     *           "field": "images",
                     *           "message": "Cần ít nhất 5 ảnh"
                     *         }
                     *       ]
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createRoomType: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RoomTypeInput"];
            };
        };
        responses: {
            /** @description Đã tạo */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedRoomType"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
        };
    };
    updateRoomType: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
                roomTypeId: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RoomTypeInput"] & components["schemas"]["VersionInput"];
            };
        };
        responses: {
            /** @description Đã lưu */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedRoomType"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["VersionConflict"];
        };
    };
    listPropertiesForReview: {
        parameters: {
            query?: {
                /** @description Mặc định PENDING_REVIEW */
                status?: components["schemas"]["PropertyStatus"];
                /** @description Giá trị `nextCursor` của trang trước */
                cursor?: components["parameters"]["Cursor"];
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK, tạo trước đứng trước */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedPropertyList"];
                };
            };
            400: components["responses"]["ValidationError"];
        };
    };
    getPropertyForReview: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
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
                    "application/json": components["schemas"]["ManagedProperty"];
                };
            };
            404: components["responses"]["NotFound"];
        };
    };
    approveProperty: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VersionInput"];
            };
        };
        responses: {
            /** @description Đã duyệt */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedProperty"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["InvalidStatus"];
        };
    };
    rejectProperty: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                propertyId: components["parameters"]["PropertyId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VersionInput"] & {
                    reason: string;
                };
            };
        };
        responses: {
            /** @description Đã từ chối */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedProperty"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["InvalidStatus"];
        };
    };
}
