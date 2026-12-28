package vn.travelbook.catalog.service;

import io.micrometer.core.instrument.MeterRegistry;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.catalog.dto.PropertySearch;
import vn.travelbook.catalog.dto.Views.PropertySearchPage;
import vn.travelbook.catalog.util.Slugs;

/**
 * Cache kết quả tìm kiếm trong Redis và để tự hết hạn: một property nằm trong rất nhiều kết quả nên không xóa
 * theo event. Lớp này không mở transaction, để lượt trúng cache không chiếm kết nối database.
 */
@Service
public class CachedSearchService {

    /** Bằng PAGE_SIZE của trang tìm kiếm ở frontend. Trang chủ dùng size khác vì Next.js đã cache. */
    static final int CACHED_SIZE = 12;

    static final int MAX_PAGE = 5;
    static final int MAX_BYTES = 100_000;
    static final Duration TTL = Duration.ofSeconds(60);

    /** Đổi số phiên bản khi PropertySearchPage đổi cấu trúc. */
    static final String KEY_PREFIX = "search:v1:";

    /** Redis lỗi thì bỏ qua nó một lúc, để các request sau không phải chờ timeout. */
    private static final Duration PAUSE_AFTER_ERROR = Duration.ofSeconds(5);

    private static final Logger log = LoggerFactory.getLogger(CachedSearchService.class);

    private final PublicCatalogService catalog;
    private final StringRedisTemplate redis;
    private final JsonMapper json;
    private final MeterRegistry metrics;
    private final ConcurrentMap<String, CompletableFuture<PropertySearchPage>> loading = new ConcurrentHashMap<>();

    private volatile long lastErrorNanos = System.nanoTime() - PAUSE_AFTER_ERROR.toNanos();

    CachedSearchService(
            PublicCatalogService catalog, StringRedisTemplate redis, JsonMapper json, MeterRegistry metrics) {
        this.catalog = catalog;
        this.redis = redis;
        this.json = json;
        this.metrics = metrics;
    }

    public PropertySearchPage search(PropertySearch search) {
        if (!cacheable(search)) {
            count("skipped");
            return catalog.search(search);
        }
        String key = key(search);
        // Trong một instance, các request giống nhau đến cùng lúc chỉ đọc một lần.
        CompletableFuture<PropertySearchPage> mine = new CompletableFuture<>();
        CompletableFuture<PropertySearchPage> other = loading.putIfAbsent(key, mine);
        if (other != null) {
            count("shared");
            return join(other);
        }
        try {
            PropertySearchPage page = readOrLoad(key, search);
            mine.complete(page);
            return page;
        } catch (Throwable e) {
            mine.completeExceptionally(e);
            throw e;
        } finally {
            loading.remove(key, mine);
        }
    }

    private PropertySearchPage readOrLoad(String key, PropertySearch search) {
        PropertySearchPage cached = read(key);
        if (cached != null) {
            count("hit");
            return cached;
        }
        count("miss");
        PropertySearchPage page = catalog.search(search);
        write(key, page);
        return page;
    }

    /** Từ khóa và khoảng giá mỗi người gõ một kiểu: ít dùng lại mà tạo ra vô số key. */
    private static boolean cacheable(PropertySearch search) {
        return search.size() == CACHED_SIZE
                && search.page() <= MAX_PAGE
                && search.minPrice() == null
                && search.maxPrice() == null
                && Slugs.slugify(search.q()).isEmpty()
                && noNulls(search.type())
                && noNulls(search.starRating())
                && noNulls(search.amenities())
                && noNulls(search.cancellationPolicy());
    }

    private static boolean noNulls(List<?> values) {
        return values == null || values.stream().allMatch(value -> value != null);
    }

    /** Cùng bộ lọc thì cùng key, dù khác thứ tự, bị lặp, có dấu hay không dấu. */
    private String key(PropertySearch search) {
        PropertySearch normalized = new PropertySearch(
                Slugs.slugify(search.city()),
                null,
                sorted(search.type()),
                sorted(search.starRating()),
                sorted(search.amenities()),
                sorted(search.cancellationPolicy()),
                null,
                null,
                search.sort(),
                search.page(),
                search.size());
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(normalized));
            return KEY_PREFIX + HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static <T> List<T> sorted(List<T> values) {
        return values == null ? List.of() : values.stream().distinct().sorted().toList();
    }

    private PropertySearchPage read(String key) {
        if (redisPaused()) {
            return null;
        }
        try {
            String value = redis.opsForValue().get(key);
            return value == null ? null : json.readValue(value, PropertySearchPage.class);
        } catch (DataAccessException e) {
            pauseRedis(e);
        } catch (JacksonException e) {
            log.warn("Không đọc được kết quả tìm kiếm trong cache, sẽ ghi lại: {}", e.getMessage());
        }
        return null;
    }

    private void write(String key, PropertySearchPage page) {
        if (redisPaused()) {
            return;
        }
        String value = json.writeValueAsString(page);
        if (value.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            return;
        }
        try {
            redis.opsForValue().set(key, value, TTL);
        } catch (DataAccessException e) {
            pauseRedis(e);
        }
    }

    private boolean redisPaused() {
        return System.nanoTime() - lastErrorNanos < PAUSE_AFTER_ERROR.toNanos();
    }

    private void pauseRedis(DataAccessException e) {
        lastErrorNanos = System.nanoTime();
        count("error");
        log.warn("Redis lỗi, tạm đọc thẳng database {} giây: {}", PAUSE_AFTER_ERROR.toSeconds(), e.getMessage());
    }

    private void count(String result) {
        metrics.counter("catalog.search.cache", "result", result).increment();
    }

    private static PropertySearchPage join(CompletableFuture<PropertySearchPage> other) {
        try {
            return other.join();
        } catch (CompletionException e) {
            if (e.getCause() instanceof RuntimeException cause) {
                throw cause;
            }
            throw e;
        }
    }
}
