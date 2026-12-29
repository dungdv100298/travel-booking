// Sinh tự động từ docs/contracts/payment.yaml bằng `pnpm gen:api`. Không sửa tay.
export interface paths {
    "/api/v1/payments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Tình trạng thanh toán của một booking của tôi */
        get: operations["getMyPayment"];
        put?: never;
        /**
         * Tạo một lần trả tiền cho booking PENDING (quyền `booking:create`)
         * @description Số tiền và hạn trả lấy từ `booking-service`, không nhận từ client. Chuyển trình duyệt sang `redirectUrl`;
         *     trả xong khách quay về `/checkout/{bookingId}?payment=return`.
         *
         *     Lần trả trước thất bại hoặc bị bỏ dở thì gọi lại với `Idempotency-Key` mới. Trùng key trả lại lần trả cũ.
         */
        post: operations["createPayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/payments/webhooks/{gateway}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Cổng thanh toán báo kết quả (IPN)
         * @description Công khai, xác thực bằng chữ ký HMAC-SHA512 trong query string. Luôn trả HTTP 200; `RspCode` theo quy ước
         *     của VNPay: `00` đã ghi nhận, `01` không có đơn, `02` đã xử lý trước đó, `04` sai số tiền, `97` sai chữ ký.
         */
        get: operations["paymentWebhook"];
        put?: never;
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
         * @description SIMULATOR là cổng giả lập, chỉ có ở profile dev. VNPAY thêm ở đợt 2.
         * @enum {string}
         */
        PaymentMethod: "SIMULATOR";
        CreatePaymentRequest: {
            /** Format: int64 */
            bookingId: number;
            method: components["schemas"]["PaymentMethod"];
        };
        PaymentRedirect: {
            /** Format: int64 */
            paymentId: number;
            /** Format: uri */
            redirectUrl: string;
            /**
             * Format: date-time
             * @description Bằng hạn giữ chỗ của booking
             */
            expiresAt: string;
        };
        Payment: {
            /** Format: int64 */
            id: number;
            /** Format: int64 */
            bookingId: number;
            /** Format: int64 */
            amount: number;
            /** @enum {string} */
            status: "PENDING" | "COMPLETED" | "PARTIALLY_REFUNDED" | "REFUNDED";
            lastAttempt: components["schemas"]["PaymentAttempt"];
            refunds: components["schemas"]["Refund"][];
        };
        PaymentAttempt: {
            method: components["schemas"]["PaymentMethod"];
            /**
             * @description PENDING cũng gồm lần trả khách đã bỏ dở
             * @enum {string}
             */
            status: "PENDING" | "SUCCEEDED" | "FAILED";
            /** @description Câu tiếng Việt cho khách */
            failureReason: string | null;
            /** Format: date-time */
            createdAt: string;
        };
        Refund: {
            /** Format: int64 */
            amount: number;
            /** @enum {string} */
            status: "PROCESSING" | "SUCCEEDED";
            /**
             * @description - `LATE_PAYMENT`: tiền về khi booking đã hủy
             *     - `DUPLICATE_PAYMENT`: khách trả hai lần, hoàn lần thừa
             * @enum {string}
             */
            reason: "LATE_PAYMENT" | "DUPLICATE_PAYMENT";
            /** Format: date-time */
            createdAt: string;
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
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getMyPayment: {
        parameters: {
            query: {
                bookingId: number;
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
                    "application/json": components["schemas"]["Payment"];
                };
            };
            /** @description `NOT_FOUND`: booking chưa có lần trả nào, hoặc của người khác */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createPayment: {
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
                 *       "bookingId": 45231,
                 *       "method": "SIMULATOR"
                 *     }
                 */
                "application/json": components["schemas"]["CreatePaymentRequest"];
            };
        };
        responses: {
            /** @description Lần trả đã tạo, kể cả khi gửi trùng Idempotency-Key */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentRedirect"];
                };
            };
            400: components["responses"]["ValidationError"];
            404: components["responses"]["NotFound"];
            /**
             * @description - `ALREADY_PAID`: booking đã được trả tiền
             *     - `BOOKING_NOT_PAYABLE`: booking đã hủy hoặc còn dưới 1 phút giữ chỗ
             *     - `MANUAL_CONFIRMATION_UNSUPPORTED`: chỗ nghỉ phải xác nhận thủ công, chưa thanh toán được
             */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description `PAYMENT_METHOD_UNAVAILABLE`: phương thức chưa bật ở môi trường này */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description `BOOKING_UNAVAILABLE`: chưa kiểm tra được booking, thử lại sau */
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
    paymentWebhook: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gateway: "simulator";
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
                    "application/json": {
                        RspCode: string;
                        Message: string;
                    };
                };
            };
            404: components["responses"]["NotFound"];
        };
    };
}
