package vn.travelbook.catalog.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceClientConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.catalog.dto.PropertySearch;
import vn.travelbook.catalog.dto.PropertySearch.Sort;
import vn.travelbook.catalog.dto.Views.PropertySearchPage;
import vn.travelbook.catalog.dto.Views.PropertySummary;
import vn.travelbook.catalog.model.Address;
import vn.travelbook.catalog.model.CancellationPolicy;
import vn.travelbook.catalog.model.ConfirmationMode;
import vn.travelbook.catalog.model.Image;
import vn.travelbook.catalog.model.PropertyType;
import vn.travelbook.catalog.repository.CatalogJdbc.Amenity;

/** Redis thật, database giả. */
@Testcontainers
class CachedSearchServiceTest {

    @Container
    static final GenericContainer<?> REDIS = new GenericContainer<>("redis:8.12.2-alpine").withExposedPorts(6379);

    static LettuceConnectionFactory connections;
    static StringRedisTemplate redis;

    final PublicCatalogService catalog = mock();
    final SimpleMeterRegistry metrics = new SimpleMeterRegistry();
    final CachedSearchService service = new CachedSearchService(catalog, redis, new JsonMapper(), metrics);

    @BeforeAll
    static void connect() {
        connections = connect(REDIS.getHost(), REDIS.getMappedPort(6379), Duration.ofSeconds(5));
        redis = new StringRedisTemplate(connections);
    }

    @AfterAll
    static void disconnect() {
        connections.destroy();
    }

    @BeforeEach
    void clear() {
        redis.delete(redis.keys("*"));
        when(catalog.search(any())).thenReturn(page("Sen Vàng"));
    }

    @Test
    void secondSearchComesFromRedis() {
        PropertySearchPage first = service.search(city("Đà Nẵng"));
        PropertySearchPage second = service.search(city("Đà Nẵng"));

        assertThat(second).isEqualTo(first).isEqualTo(page("Sen Vàng"));
        verify(catalog, times(1)).search(any());
        String key = redis.keys("*").iterator().next();
        assertThat(key).startsWith("search:v1:");
        assertThat(redis.getExpire(key)).isBetween(50L, 60L);
        assertThat(counted("miss")).isEqualTo(1);
        assertThat(counted("hit")).isEqualTo(1);
    }

    @Test
    void sameFiltersShareOneKey() {
        service.search(search("Đà Nẵng", null, List.of(5, 4), List.of("WIFI", "POOL"), null, Sort.RECOMMENDED, 1, 12));
        service.search(search(" da nang", " ", List.of(4, 5, 4), List.of("POOL", "WIFI"), null, null, null, 12));

        verify(catalog, times(1)).search(any());
    }

    @Test
    void differentFiltersNeverShareAKey() {
        List<PropertySearch> searches = List.of(
                city(null),
                city("da-nang"),
                city("ha-noi"),
                search("da-nang", null, List.of(5), null, null, null, 1, 12),
                search("da-nang", null, null, List.of("WIFI"), null, null, 1, 12),
                search("da-nang", null, null, List.of("WIFI", "POOL"), null, null, 1, 12),
                search("da-nang", null, null, List.of("WIFI,POOL"), null, null, 1, 12),
                search("da-nang", null, null, null, null, Sort.PRICE_ASC, 1, 12),
                search("da-nang", null, null, null, null, null, 2, 12),
                new PropertySearch("da-nang", null, List.of(PropertyType.HOTEL), null, null, null, null, null, null, 1, 12),
                new PropertySearch("da-nang", null, null, null, null, List.of(CancellationPolicy.FLEXIBLE), null, null, null, 1, 12));

        searches.forEach(service::search);

        assertThat(redis.keys("*")).hasSize(searches.size());
        verify(catalog, times(searches.size())).search(any());
    }

    static List<PropertySearch> notCached() {
        return List.of(
                search("da-nang", "gần biển", null, null, null, null, 1, 12),
                search("da-nang", null, null, null, 500_000L, null, 1, 12),
                new PropertySearch("da-nang", null, null, null, null, null, null, 900_000L, null, 1, 12),
                search("da-nang", null, null, null, null, null, 6, 12),
                search("da-nang", null, null, null, null, null, 1, 8),
                search("da-nang", null, null, null, null, null, 1, 50),
                search("da-nang", null, null, Arrays.asList("WIFI", null), null, null, 1, 12));
    }

    @ParameterizedTest
    @MethodSource
    void notCached(PropertySearch search) {
        service.search(search);
        service.search(search);

        verify(catalog, times(2)).search(any());
        assertThat(redis.keys("*")).isEmpty();
        assertThat(counted("skipped")).isEqualTo(2);
    }

    @Test
    void oversizedResultIsReturnedButNotStored() {
        PropertySearchPage big = page("x".repeat(CachedSearchService.MAX_BYTES));
        when(catalog.search(any())).thenReturn(big);

        assertThat(service.search(city("da-nang"))).isEqualTo(big);
        assertThat(redis.keys("*")).isEmpty();
    }

    @Test
    void unreadableEntryIsReplaced() {
        service.search(city("da-nang"));
        String key = redis.keys("*").iterator().next();
        redis.opsForValue().set(key, "{hỏng");

        assertThat(service.search(city("da-nang"))).isEqualTo(page("Sen Vàng"));
        assertThat(redis.opsForValue().get(key)).contains("Sen Vàng");
        assertThat(redis.getExpire(key)).isPositive();
    }

    @Test
    void simultaneousSearchesLoadOnce() throws Exception {
        int threads = 50;
        CountDownLatch start = new CountDownLatch(1);
        when(catalog.search(any())).thenAnswer(call -> {
            Thread.sleep(200);
            return page("Sen Vàng");
        });

        try (var pool = Executors.newFixedThreadPool(threads)) {
            List<Future<PropertySearchPage>> results = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                results.add(pool.submit(() -> {
                    start.await();
                    return service.search(city("da-nang"));
                }));
            }
            start.countDown();
            for (Future<PropertySearchPage> result : results) {
                assertThat(result.get()).isEqualTo(page("Sen Vàng"));
            }
        }

        verify(catalog, times(1)).search(any());
    }

    @Test
    void failedLoadIsNotRemembered() {
        when(catalog.search(any())).thenThrow(new IllegalStateException("database lỗi")).thenReturn(page("Sen Vàng"));

        assertThatThrownBy(() -> service.search(city("da-nang"))).hasMessage("database lỗi");
        assertThat(service.search(city("da-nang"))).isEqualTo(page("Sen Vàng"));
    }

    @Test
    void redisDownFallsBackToDatabaseAndIsNotAskedAgainAtOnce() {
        LettuceConnectionFactory broken = connect("127.0.0.1", 1, Duration.ofMillis(100));
        try {
            CachedSearchService offline =
                    new CachedSearchService(catalog, new StringRedisTemplate(broken), new JsonMapper(), metrics);

            for (int i = 0; i < 20; i++) {
                assertThat(offline.search(city("da-nang"))).isEqualTo(page("Sen Vàng"));
            }

            verify(catalog, times(20)).search(any());
            assertThat(counted("error")).isEqualTo(1);
        } finally {
            broken.destroy();
        }
    }

    private double counted(String result) {
        return metrics.counter("catalog.search.cache", "result", result).count();
    }

    private static LettuceConnectionFactory connect(String host, int port, Duration timeout) {
        LettuceConnectionFactory factory = new LettuceConnectionFactory(
                new RedisStandaloneConfiguration(host, port),
                LettuceClientConfiguration.builder().commandTimeout(timeout).build());
        factory.afterPropertiesSet();
        factory.start();
        return factory;
    }

    private static PropertySearch city(String city) {
        return search(city, null, null, null, null, null, 1, 12);
    }

    private static PropertySearch search(
            String city, String q, List<Integer> stars, List<String> amenities, Long minPrice, Sort sort, Integer page, int size) {
        return new PropertySearch(city, q, null, stars, amenities, null, minPrice, null, sort, page, size);
    }

    private static PropertySearchPage page(String name) {
        PropertySummary item = new PropertySummary(
                7L, "sen-vang", name, PropertyType.HOTEL, null, "Gần biển",
                new Address("1 Võ Nguyên Giáp", null, "Sơn Trà", "Đà Nẵng"), 16.06, 108.24,
                List.of(new Image("https://example.com/1.jpg", null)), List.of(new Amenity("WIFI", "Wifi miễn phí")),
                CancellationPolicy.FLEXIBLE, ConfirmationMode.INSTANT, 700_000L);
        return new PropertySearchPage(List.of(item), 1, 12, 1, 1);
    }
}
