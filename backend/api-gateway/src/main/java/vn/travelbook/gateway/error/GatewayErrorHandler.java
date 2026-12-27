package vn.travelbook.gateway.error;

import java.io.IOException;
import java.util.concurrent.TimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.webflux.error.ErrorWebExceptionHandler;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

@Component
@Order(-2)
class GatewayErrorHandler implements ErrorWebExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GatewayErrorHandler.class);

    private final Problems problems;

    GatewayErrorHandler(Problems problems) {
        this.problems = problems;
    }

    @Override
    public Mono<Void> handle(ServerWebExchange exchange, Throwable e) {
        if (exchange.getResponse().isCommitted()) {
            return Mono.error(e);
        }
        HttpStatus status = e instanceof ResponseStatusException r
                ? HttpStatus.valueOf(r.getStatusCode().value())
                : e instanceof IOException || e instanceof TimeoutException
                        ? HttpStatus.SERVICE_UNAVAILABLE
                        : HttpStatus.INTERNAL_SERVER_ERROR;
        String path = exchange.getRequest().getPath().value();
        return switch (status) {
            case NOT_FOUND ->
                problems.write(exchange.getResponse(), status, "NOT_FOUND", "Không tìm thấy địa chỉ này");
            case SERVICE_UNAVAILABLE, BAD_GATEWAY, GATEWAY_TIMEOUT -> {
                log.warn("Service phía sau không phản hồi: {} ({})", path, e.toString());
                yield problems.write(
                        exchange.getResponse(),
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "SERVICE_UNAVAILABLE",
                        "Hệ thống đang bận, vui lòng thử lại");
            }
            case INTERNAL_SERVER_ERROR -> {
                log.error("Lỗi ngoài dự kiến ở gateway: {}", path, e);
                yield problems.write(
                        exchange.getResponse(), status, "INTERNAL_ERROR", "Có lỗi xảy ra, vui lòng thử lại sau");
            }
            default -> problems.write(exchange.getResponse(), status, status.name(), "Yêu cầu không được hỗ trợ");
        };
    }
}
