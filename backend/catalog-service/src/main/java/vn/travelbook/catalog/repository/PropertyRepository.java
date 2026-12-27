package vn.travelbook.catalog.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import vn.travelbook.catalog.model.Property;
import vn.travelbook.catalog.model.PropertyStatus;

public interface PropertyRepository extends JpaRepository<Property, Long> {

    Optional<Property> findByIdAndSupplierId(Long id, UUID supplierId);

    Optional<Property> findByIdAndStatus(Long id, PropertyStatus status);

    Optional<Property> findBySlugAndStatus(String slug, PropertyStatus status);

    boolean existsBySlug(String slug);

    @Query("""
            select p from Property p
             where p.supplierId = :supplierId and (:status is null or p.status = :status) and p.id < :before
             order by p.id desc
            """)
    List<Property> findMine(UUID supplierId, PropertyStatus status, long before, Limit limit);

    @Query("select p from Property p where p.status = :status and p.id > :after order by p.id")
    List<Property> findForReview(PropertyStatus status, long after, Limit limit);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Property p
               set p.status = PENDING_REVIEW, p.rejectionReason = null, p.submittedAt = :now, p.updatedAt = :now,
                   p.version = p.version + 1
             where p.id = :id and p.version = :version and p.status in (DRAFT, REJECTED)
            """)
    int submit(Long id, long version, Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Property p
               set p.status = :decision, p.rejectionReason = :reason, p.updatedAt = :now, p.version = p.version + 1
             where p.id = :id and p.version = :version and p.status = PENDING_REVIEW
            """)
    int decide(Long id, long version, PropertyStatus decision, String reason, Instant now);
}
