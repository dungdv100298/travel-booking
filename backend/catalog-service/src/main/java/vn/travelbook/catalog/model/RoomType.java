package vn.travelbook.catalog.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.travelbook.catalog.dto.RoomTypeInput;

@Entity
public class RoomType {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long propertyId;
    private String name;
    private String description;
    private Integer areaSqm;
    private String bedType;
    private int maxAdults;
    private int maxChildren;

    @JdbcTypeCode(SqlTypes.ARRAY)
    private List<String> amenities;

    @ElementCollection
    @CollectionTable(name = "room_type_image", joinColumns = @JoinColumn(name = "room_type_id"))
    @OrderColumn(name = "position")
    private List<Image> images = new ArrayList<>();

    private int totalRooms;
    private long basePrice;
    private boolean active;
    private Instant createdAt;
    private Instant updatedAt;

    @Version
    private long version;

    protected RoomType() {}

    public RoomType(Long propertyId, RoomTypeInput input, Instant now) {
        this.propertyId = propertyId;
        this.createdAt = now;
        update(input, now);
    }

    public void update(RoomTypeInput input, Instant now) {
        name = input.name();
        description = input.description();
        areaSqm = input.areaSqm();
        bedType = input.bedType();
        maxAdults = input.maxAdults();
        maxChildren = input.maxChildren();
        amenities = input.amenities();
        if (!images.equals(input.images())) {
            images.clear();
            images.addAll(input.images());
        }
        totalRooms = input.totalRooms();
        basePrice = input.basePrice();
        active = input.active();
        updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public Long getPropertyId() {
        return propertyId;
    }

    public String getName() {
        return name;
    }

    public String getDescription() {
        return description;
    }

    public Integer getAreaSqm() {
        return areaSqm;
    }

    public String getBedType() {
        return bedType;
    }

    public int getMaxAdults() {
        return maxAdults;
    }

    public int getMaxChildren() {
        return maxChildren;
    }

    public List<String> getAmenities() {
        return amenities;
    }

    public List<Image> getImages() {
        return images;
    }

    public int getTotalRooms() {
        return totalRooms;
    }

    public long getBasePrice() {
        return basePrice;
    }

    public boolean isActive() {
        return active;
    }

    public long getVersion() {
        return version;
    }
}
