package vn.travelbook.payment.controller;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.common.web.ApiException;
import vn.travelbook.payment.gateway.PaymentGateway;
import vn.travelbook.payment.gateway.PaymentGateways;
import vn.travelbook.payment.service.NoticeService;

/** Cổng thanh toán gọi vào, không có token. Trả lời theo quy ước của VNPay: mã khác 00 và 02 thì cổng gọi lại. */
@RestController
class WebhookController {

    private static final Logger log = LoggerFactory.getLogger(WebhookController.class);

    record Reply(@JsonProperty("RspCode") String code, @JsonProperty("Message") String message) {}

    private final PaymentGateways gateways;
    private final NoticeService notices;

    WebhookController(PaymentGateways gateways, NoticeService notices) {
        this.gateways = gateways;
        this.notices = notices;
    }

    @GetMapping("/api/v1/payments/webhooks/{gateway}")
    Reply receive(@PathVariable("gateway") String name, @RequestParam Map<String, String> params) {
        PaymentGateway gateway =
                gateways.find(name).orElseThrow(() -> ApiException.notFound("Không có cổng thanh toán này"));
        try {
            return switch (notices.record(gateway, params)) {
                case RECORDED -> new Reply("00", "Confirm Success");
                case ORDER_NOT_FOUND -> new Reply("01", "Order not found");
                case ALREADY_RECORDED -> new Reply("02", "Order already confirmed");
                case WRONG_AMOUNT -> new Reply("04", "Invalid amount");
                case BAD_SIGNATURE -> new Reply("97", "Invalid signature");
            };
        } catch (RuntimeException e) {
            log.error("Không ghi nhận được thông báo thanh toán, cổng sẽ gọi lại", e);
            return new Reply("99", "Unknown error");
        }
    }
}
