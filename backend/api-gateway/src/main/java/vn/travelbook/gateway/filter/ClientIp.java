package vn.travelbook.gateway.filter;

import java.net.InetSocketAddress;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.web.server.util.matcher.IpAddressServerWebExchangeMatcher;
import org.springframework.security.web.server.util.matcher.ServerWebExchangeMatcher;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** Tìm IP thật của khách. Header X-Forwarded-For chỉ được tin khi do BFF gửi. */
@Component
class ClientIp {

    private final List<IpAddressServerWebExchangeMatcher> trustedProxies;

    ClientIp(@Value("${travelbook.gateway.trusted-proxies}") List<String> trustedProxies) {
        this.trustedProxies = trustedProxies.stream().map(IpAddressServerWebExchangeMatcher::new).toList();
    }

    /** Rỗng khi BFF gọi cho chính nó (dữ liệu cache chung), tức là không gắn với khách nào. */
    Mono<Optional<String>> resolve(ServerWebExchange exchange) {
        return Flux.fromIterable(trustedProxies)
                .concatMap(proxy -> proxy.matches(exchange))
                .any(ServerWebExchangeMatcher.MatchResult::isMatch)
                .map(trusted -> trusted ? forwarded(exchange) : Optional.of(remote(exchange)));
    }

    private static Optional<String> forwarded(ServerWebExchange exchange) {
        String header = exchange.getRequest().getHeaders().getFirst("X-Forwarded-For");
        if (header == null || header.isBlank()) {
            return Optional.empty();
        }
        // Phần tử cuối do chính BFF thêm vào; các phần tử trước có thể do khách tự đặt.
        String ip = header.substring(header.lastIndexOf(',') + 1).strip();
        return ip.isEmpty() || ip.length() > 45 ? Optional.empty() : Optional.of(ip);
    }

    private static String remote(ServerWebExchange exchange) {
        InetSocketAddress address = exchange.getRequest().getRemoteAddress();
        return address == null || address.getAddress() == null ? "unknown" : address.getAddress().getHostAddress();
    }
}
