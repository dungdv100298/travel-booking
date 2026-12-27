package vn.travelbook.catalog.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.catalog.dto.Views.ManagedProperty;
import vn.travelbook.catalog.dto.Views.ManagedPropertySummary;
import vn.travelbook.catalog.event.CatalogEvents;
import vn.travelbook.catalog.mapper.ViewMapper;
import vn.travelbook.catalog.model.Property;
import vn.travelbook.catalog.model.PropertyStatus;
import vn.travelbook.catalog.repository.CatalogJdbc;
import vn.travelbook.catalog.repository.PropertyRepository;
import vn.travelbook.common.security.CurrentUser;
import vn.travelbook.common.web.ApiException;
import vn.travelbook.common.web.CursorPage;
import vn.travelbook.common.web.Cursors;

/** Staff duyệt listing. */
@Service
@Transactional
@PreAuthorize("hasAuthority('property:review')")
public class ReviewService {

    private final PropertyRepository properties;
    private final CatalogJdbc catalog;
    private final CatalogEvents events;
    private final ViewMapper mapper;
    private final Clock clock;

    ReviewService(
            PropertyRepository properties, CatalogJdbc catalog, CatalogEvents events, ViewMapper mapper, Clock clock) {
        this.properties = properties;
        this.catalog = catalog;
        this.events = events;
        this.mapper = mapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CursorPage<ManagedPropertySummary> list(PropertyStatus status, String cursor, int limit) {
        Long after = Cursors.decode(cursor);
        List<Property> rows = properties.findForReview(
                status == null ? PropertyStatus.PENDING_REVIEW : status, after == null ? 0 : after, Limit.of(limit + 1));
        return CursorPage.of(mapper.managedSummaries(rows), limit, item -> item.summary().id());
    }

    @Transactional(readOnly = true)
    public ManagedProperty get(Long id) {
        return mapper.managed(find(id));
    }

    public ManagedProperty approve(CurrentUser staff, Long id, long version) {
        return decide(staff, id, version, PropertyStatus.APPROVED, null);
    }

    public ManagedProperty reject(CurrentUser staff, Long id, long version, String reason) {
        return decide(staff, id, version, PropertyStatus.REJECTED, reason);
    }

    private ManagedProperty decide(CurrentUser staff, Long id, long version, PropertyStatus decision, String reason) {
        Instant now = clock.instant();
        if (properties.decide(id, version, decision, reason, now) == 0) {
            if (find(id).getStatus() != PropertyStatus.PENDING_REVIEW) {
                throw ApiException.conflict("INVALID_STATUS", "Chỗ ở này không còn chờ duyệt, có thể đã được xử lý");
            }
            throw new ObjectOptimisticLockingFailureException(Property.class, id);
        }
        catalog.logReview(id, decision.name(), staff, reason, now);
        Property property = find(id);
        events.propertyUpdated(property);
        return mapper.managed(property);
    }

    private Property find(Long id) {
        return properties.findById(id).orElseThrow(() -> ApiException.notFound("Không tìm thấy chỗ ở"));
    }
}
