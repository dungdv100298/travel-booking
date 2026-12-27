package vn.travelbook.catalog.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import vn.travelbook.catalog.dto.PropertySearch;
import vn.travelbook.catalog.util.Slugs;
import vn.travelbook.common.security.CurrentUser;

/** Truy vấn viết bằng SQL: tìm kiếm, gợi ý địa điểm, tiện nghi, audit log. */
@Repository
public class CatalogJdbc {

    public record Amenity(String code, String name) {}

    public record Location(String city, String citySlug, long propertyCount) {}

    public record SearchResult(List<Long> ids, long total) {}

    private final JdbcClient jdbc;

    CatalogJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Amenity> amenities() {
        return jdbc.sql("SELECT code, name FROM amenity ORDER BY sort_order").query(Amenity.class).list();
    }

    public SearchResult search(PropertySearch search) {
        List<String> where = new ArrayList<>(List.of("p.status = 'APPROVED'"));
        Map<String, Object> params = new HashMap<>();
        // Giá trị đã qua slugify chỉ còn [a-z0-9-] nên không chứa ký tự đại diện của LIKE.
        addLike(where, params, "p.city_slug", "city", search.city());
        addLike(where, params, "p.search_slug", "q", search.q());
        addIn(where, params, "p.type", "types", search.type());
        addIn(where, params, "p.star_rating", "stars", search.starRating());
        addIn(where, params, "p.cancellation_policy", "policies", search.cancellationPolicy());
        if (search.amenities() != null && !search.amenities().isEmpty()) {
            where.add("p.amenities @> CAST(:amenities AS text[])");
            params.put("amenities", search.amenities().toArray(String[]::new));
        }
        if (search.minPrice() != null) {
            where.add("r.price_from >= :minPrice");
            params.put("minPrice", search.minPrice());
        }
        if (search.maxPrice() != null) {
            where.add("r.price_from <= :maxPrice");
            params.put("maxPrice", search.maxPrice());
        }
        String from = """
                 FROM property p
                 LEFT JOIN LATERAL (SELECT min(base_price) AS price_from FROM room_type
                                     WHERE property_id = p.id AND active) r ON true
                WHERE """ + " " + String.join(" AND ", where);
        String orderBy = switch (search.sort()) {
            case RECOMMENDED -> "p.star_rating DESC NULLS LAST, p.id";
            case PRICE_ASC -> "r.price_from NULLS LAST, p.id";
            case PRICE_DESC -> "r.price_from DESC NULLS LAST, p.id";
        };
        long total = jdbc.sql("SELECT count(*)" + from).params(params).query(Long.class).single();
        List<Long> ids = jdbc.sql("SELECT p.id" + from + " ORDER BY " + orderBy + " LIMIT :size OFFSET :offset")
                .params(params)
                .param("size", search.size())
                .param("offset", (long) (search.page() - 1) * search.size())
                .query(Long.class)
                .list();
        return new SearchResult(ids, total);
    }

    private static void addLike(
            List<String> where, Map<String, Object> params, String column, String name, String value) {
        String slug = Slugs.slugify(value);
        if (!slug.isEmpty()) {
            where.add(column + " LIKE :" + name);
            params.put(name, "%" + slug + "%");
        }
    }

    private static void addIn(
            List<String> where, Map<String, Object> params, String column, String name, List<?> values) {
        if (values != null && !values.isEmpty()) {
            where.add(column + " IN (:" + name + ")");
            params.put(name, values.stream().map(v -> v instanceof Enum<?> e ? e.name() : v).toList());
        }
    }

    public List<Location> locations(String q, int limit) {
        return jdbc.sql("""
                SELECT min(city) AS city, city_slug, count(*) AS property_count
                  FROM property
                 WHERE status = 'APPROVED' AND city_slug LIKE :pattern
                 GROUP BY city_slug
                 ORDER BY city_slug LIKE :prefix DESC, count(*) DESC, city_slug
                 LIMIT :limit
                """)
                .param("pattern", "%" + Slugs.slugify(q) + "%")
                .param("prefix", Slugs.slugify(q) + "%")
                .param("limit", limit)
                .query(Location.class)
                .list();
    }

    public void logReview(Long propertyId, String action, CurrentUser actor, String reason, Instant at) {
        jdbc.sql("""
                INSERT INTO property_review_log (property_id, action, actor_id, actor_name, reason, at)
                VALUES (:propertyId, :action, :actorId, :actorName, :reason, :at)
                """)
                .param("propertyId", propertyId)
                .param("action", action)
                .param("actorId", actor.id())
                .param("actorName", actor.name())
                .param("reason", reason)
                .param("at", Timestamp.from(at))
                .update();
    }
}
