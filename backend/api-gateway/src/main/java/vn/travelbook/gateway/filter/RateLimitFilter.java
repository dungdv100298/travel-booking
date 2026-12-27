package vn.travelbook.gateway.filter;

import java.security.Principal;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import vn.travelbook.gateway.config.RateLimitProperties;
import vn.travelbook.gateway.error.Problems;

/** Đếm theo cửa sổ cố định trong Redis, dùng chung giữa các instance gateway. */
@Component
class RateLimitFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);

    private static final long ALLOWED = 0;

    /** Trả về 0 nếu còn lượt, ngược lại là số mili giây đến khi hết cửa sổ. */
    private static final RedisScript<Long> COUNT = RedisScript.of("""
            local count = redis.call('INCR', KEYS[1])
            if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
            if count <= tonumber(ARGV[2]) then return 0 end
            return math.max(redis.call('PTTL', KEYS[1]), 1)
            """, Long.class);

    private final RateLimitProperties limits;
    private final ReactiveStringRedisTemplate redis;
    private final ClientIp clientIp;
    private final Problems problems;

    RateLimitFilter(
            RateLimitProperties limits, ReactiveStringRedisTemplate redis, ClientIp clientIp, Problems problems) {
        this.limits = limits;
        this.redis = redis;
        this.clientIp = clientIp;
        this.problems = problems;
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 100;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        var request = exchange.getRequest();
        Optional<RateLimitProperties.Policy> policy = limits.policies().stream()
                .filter(p -> p.matches(request.getMethod(), request.getPath().pathWithinApplication()))
                .findFirst();
        if (policy.isEmpty()) {
            return chain.filter(exchange);
        }
        return subject(exchange, policy.get())
                .flatMap(subject -> subject.isEmpty() ? Mono.just(ALLOWED) : count(policy.get(), subject.get()))
                .flatMap(retryAfterMs -> {
                    if (retryAfterMs == ALLOWED) {
                        return chain.filter(exchange);
                    }
                    long seconds = Math.ceilDiv(retryAfterMs, 1000);
                    exchange.getResponse().getHeaders().set(HttpHeaders.RETRY_AFTER, Long.toString(seconds));
                    return problems.write(
                            exchange.getResponse(),
                            HttpStatus.TOO_MANY_REQUESTS,
                            "RATE_LIMITED",
                            "Bạn thao tác quá nhanh, vui lòng thử lại sau");
                });
    }

    private Mono<Optional<String>> subject(ServerWebExchange exchange, RateLimitProperties.Policy policy) {
        Mono<Optional<String>> byIp = clientIp.resolve(exchange).map(ip -> ip.map(value -> "ip:" + value));
        return policy.key() == RateLimitProperties.Key.IP
                ? byIp
                : exchange.getPrincipal()
                        .map(Principal::getName)
                        .map(user -> Optional.of("user:" + user))
                        .switchIfEmpty(byIp);
    }

    private Mono<Long> count(RateLimitProperties.Policy policy, String subject) {
        long limit = (long) policy.limit() * limits.multiplier();
        return redis.execute(
                        COUNT,
                        List.of("ratelimit:" + policy.name() + ":" + subject),
                        List.of(Long.toString(limits.window().toMillis()), Long.toString(limit)))
                .next()
                .onErrorResume(e -> {
                    log.warn("Redis lỗi, tạm bỏ giới hạn tần suất: {}", e.getMessage());
                    return Mono.just(ALLOWED);
                });
    }
}
