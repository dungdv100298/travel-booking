package vn.travelbook.booking.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Bản sao property và loại phòng nhận từ catalog-service. */
@Repository
public class CatalogRefs {

    public record PropertyRef(
            Long propertyId,
            long version,
            UUID supplierId,
            String status,
            String slug,
            String name,
            String type,
            Integer starRating,
            String address,
            String city,
            String imageUrl,
            String checkInTime,
            String checkOutTime,
            String cancellationPolicy,
            String confirmationMode) {}

    public record RoomTypeRef(
            Long roomTypeId,
            long version,
            Long propertyId,
            String name,
            int maxAdults,
            int maxChildren,
            int totalRooms,
            long basePrice,
            boolean active) {

        /** Trẻ em được dùng chỗ của người lớn, người lớn không dùng được chỗ của trẻ em. */
        public boolean fits(int rooms, int adults, int children) {
            return adults <= maxAdults * rooms && adults + children <= (maxAdults + maxChildren) * rooms;
        }
    }

    private final JdbcClient jdbc;

    CatalogRefs(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void save(PropertyRef p) {
        jdbc.sql("""
                INSERT INTO property_ref (property_id, version, supplier_id, status, slug, name, type, star_rating, address,
                                          city, image_url, check_in_time, check_out_time, cancellation_policy,
                                          confirmation_mode)
                VALUES (:propertyId, :version, :supplierId, :status, :slug, :name, :type, :starRating, :address,
                        :city, :imageUrl, :checkInTime, :checkOutTime, :cancellationPolicy, :confirmationMode)
                ON CONFLICT (property_id) DO UPDATE SET
                    version = excluded.version, supplier_id = excluded.supplier_id, status = excluded.status,
                    slug = excluded.slug, name = excluded.name, type = excluded.type,
                    star_rating = excluded.star_rating, address = excluded.address, city = excluded.city,
                    image_url = excluded.image_url, check_in_time = excluded.check_in_time,
                    check_out_time = excluded.check_out_time, cancellation_policy = excluded.cancellation_policy,
                    confirmation_mode = excluded.confirmation_mode
                WHERE property_ref.version < excluded.version
                """).paramSource(p).update();
    }

    public void save(RoomTypeRef r) {
        jdbc.sql("""
                INSERT INTO room_type_ref (room_type_id, version, property_id, name, max_adults, max_children,
                                           total_rooms, base_price, active)
                VALUES (:roomTypeId, :version, :propertyId, :name, :maxAdults, :maxChildren,
                        :totalRooms, :basePrice, :active)
                ON CONFLICT (room_type_id) DO UPDATE SET
                    version = excluded.version, name = excluded.name, max_adults = excluded.max_adults,
                    max_children = excluded.max_children, total_rooms = excluded.total_rooms,
                    base_price = excluded.base_price, active = excluded.active
                WHERE room_type_ref.version < excluded.version
                """).paramSource(r).update();
    }

    public Optional<PropertyRef> property(Long propertyId) {
        return jdbc.sql("SELECT * FROM property_ref WHERE property_id = ?")
                .param(propertyId)
                .query(PropertyRef.class)
                .optional();
    }

    /** Loại phòng khách đặt được: đang bán và thuộc property đã duyệt. */
    public Optional<RoomTypeRef> openRoomType(Long roomTypeId) {
        return jdbc.sql("""
                SELECT r.* FROM room_type_ref r JOIN property_ref p USING (property_id)
                 WHERE r.room_type_id = ? AND r.active AND p.status = 'APPROVED'
                """).param(roomTypeId).query(RoomTypeRef.class).optional();
    }

    public List<RoomTypeRef> openRoomTypes(List<Long> propertyIds) {
        return jdbc.sql("""
                SELECT r.* FROM room_type_ref r JOIN property_ref p USING (property_id)
                 WHERE r.property_id IN (:propertyIds) AND r.active AND p.status = 'APPROVED'
                 ORDER BY r.property_id, r.room_type_id
                """).param("propertyIds", propertyIds).query(RoomTypeRef.class).list();
    }

    public Optional<RoomTypeRef> ownedRoomType(Long roomTypeId, UUID supplierId) {
        return jdbc.sql("""
                SELECT r.* FROM room_type_ref r JOIN property_ref p USING (property_id)
                 WHERE r.room_type_id = :roomTypeId AND p.supplier_id = :supplierId
                """)
                .param("roomTypeId", roomTypeId)
                .param("supplierId", supplierId)
                .query(RoomTypeRef.class)
                .optional();
    }
}
