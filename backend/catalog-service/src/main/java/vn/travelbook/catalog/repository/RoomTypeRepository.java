package vn.travelbook.catalog.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.travelbook.catalog.model.RoomType;

public interface RoomTypeRepository extends JpaRepository<RoomType, Long> {

    List<RoomType> findByPropertyIdOrderById(Long propertyId);

    List<RoomType> findByPropertyIdIn(Collection<Long> propertyIds);

    Optional<RoomType> findByIdAndPropertyId(Long id, Long propertyId);

    boolean existsByPropertyIdAndActiveTrue(Long propertyId);
}
