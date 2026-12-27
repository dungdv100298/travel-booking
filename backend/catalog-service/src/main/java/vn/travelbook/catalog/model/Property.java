package vn.travelbook.catalog.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.travelbook.catalog.dto.PropertyInput;
import vn.travelbook.catalog.util.Slugs;
import vn.travelbook.common.security.CurrentUser;

@Entity
public class Property {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String slug;
    private UUID supplierId;
    private String supplierName;
    private String name;

    @Enumerated(EnumType.STRING)
    private PropertyType type;

    private Integer starRating;
    private String shortDescription;
    private String description;

    @Embedded
    private Address address;

    private String citySlug;
    private String searchSlug;
    private Double latitude;
    private Double longitude;

    @ElementCollection
    @CollectionTable(name = "property_image", joinColumns = @JoinColumn(name = "property_id"))
    @OrderColumn(name = "position")
    private List<Image> images = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    private List<String> amenities;

    @JdbcTypeCode(SqlTypes.ARRAY)
    private List<String> customAmenities;

    @JdbcTypeCode(SqlTypes.ARRAY)
    private List<String> houseRules;

    private LocalTime checkInTime;
    private LocalTime checkOutTime;

    @Enumerated(EnumType.STRING)
    private CancellationPolicy cancellationPolicy;

    @Enumerated(EnumType.STRING)
    private ConfirmationMode confirmationMode;

    @Enumerated(EnumType.STRING)
    private PropertyStatus status;

    private String rejectionReason;
    private Instant submittedAt;
    private Instant createdAt;
    private Instant updatedAt;

    @Version
    private long version;

    protected Property() {}

    public Property(CurrentUser supplier, String slug, PropertyInput input, Instant now) {
        this.supplierId = supplier.id();
        this.supplierName = supplier.name();
        this.slug = slug;
        this.status = PropertyStatus.DRAFT;
        this.createdAt = now;
        apply(input, now);
    }

    /** Trả về true nếu property đang hoạt động phải duyệt lại vì đổi tên hoặc vị trí (S-B07). */
    public boolean update(PropertyInput input, Instant now) {
        boolean needsReview = status == PropertyStatus.APPROVED
                && !(name.equals(input.name())
                        && address.equals(input.address())
                        && Objects.equals(latitude, input.latitude())
                        && Objects.equals(longitude, input.longitude()));
        apply(input, now);
        if (needsReview) {
            status = PropertyStatus.PENDING_REVIEW;
            submittedAt = now;
        }
        return needsReview;
    }

    private void apply(PropertyInput input, Instant now) {
        name = input.name();
        type = input.type();
        starRating = input.starRating();
        shortDescription = input.shortDescription();
        description = input.description();
        address = input.address();
        citySlug = Slugs.slugify(address.city());
        searchSlug = Slugs.slugify(name + " " + address.singleLine());
        latitude = input.latitude();
        longitude = input.longitude();
        if (!images.equals(input.images())) {
            images.clear();
            images.addAll(input.images());
        }
        amenities = input.amenities();
        customAmenities = input.customAmenities();
        houseRules = input.houseRules();
        checkInTime = LocalTime.parse(input.checkInTime());
        checkOutTime = LocalTime.parse(input.checkOutTime());
        cancellationPolicy = input.cancellationPolicy();
        confirmationMode = input.confirmationMode();
        updatedAt = now;
    }

    public boolean isUnderReviewOrLive() {
        return status == PropertyStatus.PENDING_REVIEW || status == PropertyStatus.APPROVED;
    }

    public Long getId() {
        return id;
    }

    public String getSlug() {
        return slug;
    }

    public UUID getSupplierId() {
        return supplierId;
    }

    public String getSupplierName() {
        return supplierName;
    }

    public String getName() {
        return name;
    }

    public PropertyType getType() {
        return type;
    }

    public Integer getStarRating() {
        return starRating;
    }

    public String getShortDescription() {
        return shortDescription;
    }

    public String getDescription() {
        return description;
    }

    public Address getAddress() {
        return address;
    }

    public Double getLatitude() {
        return latitude;
    }

    public Double getLongitude() {
        return longitude;
    }

    public List<Image> getImages() {
        return images;
    }

    public List<String> getAmenities() {
        return amenities;
    }

    public List<String> getCustomAmenities() {
        return customAmenities;
    }

    public List<String> getHouseRules() {
        return houseRules;
    }

    public LocalTime getCheckInTime() {
        return checkInTime;
    }

    public LocalTime getCheckOutTime() {
        return checkOutTime;
    }

    public CancellationPolicy getCancellationPolicy() {
        return cancellationPolicy;
    }

    public ConfirmationMode getConfirmationMode() {
        return confirmationMode;
    }

    public PropertyStatus getStatus() {
        return status;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public long getVersion() {
        return version;
    }
}
