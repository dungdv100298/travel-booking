package vn.travelbook.gateway.config;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.http.HttpMethod;
import org.springframework.http.server.PathContainer;
import org.springframework.web.util.pattern.PathPatternParser;

@ConfigurationProperties("travelbook.rate-limit")
public record RateLimitProperties(Duration window, int multiplier, List<Policy> policies) {

    public enum Key {
        /** Theo user; khách chưa đăng nhập thì theo IP. */
        USER,
        IP
    }

    public record Policy(String name, @DefaultValue List<String> methods, List<String> paths, Key key, int limit) {

        public boolean matches(HttpMethod method, PathContainer path) {
            return (methods.isEmpty() || methods.contains(method.name()))
                    && paths.stream()
                            .anyMatch(p -> PathPatternParser.defaultInstance.parse(p).matches(path));
        }
    }
}
