package vn.travelbook.catalog.service;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.catalog.dto.PropertySearch;
import vn.travelbook.catalog.dto.Views.PropertyDetail;
import vn.travelbook.catalog.dto.Views.PropertySearchPage;
import vn.travelbook.catalog.mapper.ViewMapper;
import vn.travelbook.catalog.model.Property;
import vn.travelbook.catalog.model.PropertyStatus;
import vn.travelbook.catalog.repository.CatalogJdbc;
import vn.travelbook.catalog.repository.PropertyRepository;
import vn.travelbook.common.web.ApiException;

@Service
@Transactional(readOnly = true)
public class PublicCatalogService {

    private final PropertyRepository properties;
    private final CatalogJdbc catalog;
    private final ViewMapper mapper;

    PublicCatalogService(PropertyRepository properties, CatalogJdbc catalog, ViewMapper mapper) {
        this.properties = properties;
        this.catalog = catalog;
        this.mapper = mapper;
    }

    public PropertySearchPage search(PropertySearch search) {
        CatalogJdbc.SearchResult result = catalog.search(search);
        Map<Long, Property> byId = properties.findAllById(result.ids()).stream()
                .collect(Collectors.toMap(Property::getId, Function.identity()));
        List<Property> ordered = result.ids().stream().map(byId::get).filter(Objects::nonNull).toList();
        return new PropertySearchPage(
                mapper.summaries(ordered),
                search.page(),
                search.size(),
                result.total(),
                Math.toIntExact(Math.ceilDiv(result.total(), search.size())));
    }

    public PropertyDetail get(String idOrSlug) {
        // Slug không bao giờ chỉ gồm chữ số (xem SupplierPropertyService.newSlug).
        return (idOrSlug.matches("\\d{1,18}")
                        ? properties.findByIdAndStatus(Long.valueOf(idOrSlug), PropertyStatus.APPROVED)
                        : properties.findBySlugAndStatus(idOrSlug, PropertyStatus.APPROVED))
                .map(mapper::detail)
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy chỗ ở"));
    }

    public List<CatalogJdbc.Location> locations(String q, int limit) {
        return catalog.locations(q, limit);
    }

    public List<CatalogJdbc.Amenity> amenities() {
        return catalog.amenities();
    }
}
