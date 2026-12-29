package vn.travelbook.payment.gateway.simulator;

import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.HtmlUtils;

/** Trang trả tiền của cổng giả lập, và phần cổng gọi IPN về hệ thống. */
@RestController
@ConditionalOnBooleanProperty("travelbook.payment.simulator.enabled")
class SimulatorController {

    private static final Logger log = LoggerFactory.getLogger(SimulatorController.class);
    private static final Duration LATE = Duration.ofSeconds(20);
    private static final Duration RETRY = Duration.ofSeconds(5);
    private static final int MAX_CALLS = 10;
    private static final MediaType HTML = new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8);

    enum Action {
        SUCCESS,
        FAIL,
        LATE,
        DUPLICATE,
        ABANDON
    }

    private final SimulatorGateway gateway;
    private final SimulatorConfig.Settings settings;
    private final TaskScheduler scheduler;
    private final Clock clock;
    private final RestClient http;

    SimulatorController(
            SimulatorGateway gateway,
            SimulatorConfig.Settings settings,
            TaskScheduler scheduler,
            Clock clock,
            RestClient.Builder builder) {
        this.gateway = gateway;
        this.settings = settings;
        this.scheduler = scheduler;
        this.clock = clock;
        JdkClientHttpRequestFactory requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(2))
                .build());
        requests.setReadTimeout(Duration.ofSeconds(5));
        this.http = builder.requestFactory(requests).build();
    }

    @GetMapping(path = "/simulator", produces = MediaType.TEXT_HTML_VALUE)
    ResponseEntity<String> page(@RequestParam Map<String, String> order) {
        if (!gateway.isSigned(order)) {
            return html(HttpStatus.BAD_REQUEST, "<p>Đơn hàng không hợp lệ.</p>");
        }
        String hidden = order.entrySet().stream()
                .map(e -> "<input type=\"hidden\" name=\"%s\" value=\"%s\">"
                        .formatted(HtmlUtils.htmlEscape(e.getKey()), HtmlUtils.htmlEscape(e.getValue())))
                .collect(Collectors.joining());
        return html(HttpStatus.OK, """
                <p>%s</p>
                <p class="amount">%s₫</p>
                <form method="post" action="/simulator">%s
                  <button name="action" value="SUCCESS">Trả tiền thành công</button>
                  <button name="action" value="FAIL">Thẻ bị từ chối</button>
                  <button name="action" value="LATE">Trả tiền, báo kết quả trễ %d giây</button>
                  <button name="action" value="DUPLICATE">Trả tiền, báo kết quả hai lần</button>
                  <button name="action" value="ABANDON">Quay lại, không trả tiền</button>
                </form>
                """.formatted(
                        HtmlUtils.htmlEscape(order.get("description")),
                        "%,d".formatted(Long.parseLong(order.get("amount"))),
                        hidden,
                        LATE.toSeconds()));
    }

    @PostMapping(path = "/simulator", produces = MediaType.TEXT_HTML_VALUE)
    ResponseEntity<String> pay(@RequestParam Map<String, String> form) {
        Map<String, String> order = new LinkedHashMap<>(form);
        String action = order.remove("action");
        if (action == null || !gateway.isSigned(order)) {
            return html(HttpStatus.BAD_REQUEST, "<p>Đơn hàng không hợp lệ.</p>");
        }
        Action chosen = Action.valueOf(action);
        if (chosen != Action.ABANDON && !clock.instant().isBefore(Instant.parse(order.get("expiresAt")))) {
            return html(HttpStatus.GONE, "<p>Đơn hàng đã hết hạn, bạn chưa bị trừ tiền.</p>");
        }
        Instant now = clock.instant();
        switch (chosen) {
            case SUCCESS -> notifyAt(now, order, "SUCCESS");
            case FAIL -> notifyAt(now, order, "FAILED");
            case LATE -> notifyAt(now.plus(LATE), order, "SUCCESS");
            case DUPLICATE -> {
                notifyAt(now, order, "SUCCESS");
                notifyAt(now, order, "SUCCESS");
            }
            case ABANDON -> { /* Cổng thật cũng không báo gì cho tới khi đơn hết hạn. */ }
        }
        return ResponseEntity.status(HttpStatus.SEE_OTHER)
                .location(URI.create(order.get("returnUrl")))
                .build();
    }

    private void notifyAt(Instant when, Map<String, String> order, String result) {
        String txnRef = order.get("txnRef");
        URI ipn = URI.create(settings.ipnUrl() + "?" + gateway.signedQuery(Map.of(
                "txnRef", txnRef,
                "amount", order.get("amount"),
                "gatewayTxnId", "SIM" + txnRef,
                "result", result)));
        scheduler.schedule(() -> call(ipn, 1), when);
    }

    /** Gọi lại cho đến khi nhận 00 hoặc 02, như VNPay nhưng nhanh hơn. */
    private void call(URI ipn, int attempt) {
        String reply;
        try {
            Map<?, ?> body = http.get().uri(ipn).retrieve().body(Map.class);
            reply = body == null ? "" : String.valueOf(body.get("RspCode"));
        } catch (RestClientException e) {
            reply = e.getMessage();
        }
        log.info("Cổng giả lập gọi IPN lần {}: {}", attempt, reply);
        if (!reply.equals("00") && !reply.equals("02") && attempt < MAX_CALLS) {
            scheduler.schedule(() -> call(ipn, attempt + 1), clock.instant().plus(RETRY));
        }
    }

    private static ResponseEntity<String> html(HttpStatus status, String body) {
        return ResponseEntity.status(status).contentType(HTML).body("""
                <!DOCTYPE html>
                <html lang="vi">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <title>Cổng thanh toán giả lập</title>
                  <style>
                    body { font: 16px/1.5 system-ui, sans-serif; max-width: 26rem; margin: 3rem auto; padding: 0 1rem; }
                    .amount { font-size: 2rem; font-weight: 600; margin: 0; }
                    button { display: block; width: 100%; min-height: 3rem; margin-top: .75rem; font: inherit; }
                  </style>
                </head>
                <body>
                  <h1>Cổng thanh toán giả lập</h1>
                  <p>Chỉ dùng khi phát triển, không thu tiền thật.</p>
                """ + body + "</body></html>");
    }
}
