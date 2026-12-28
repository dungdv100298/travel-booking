package vn.travelbook.catalog.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.catalog.dto.PropertySearch;
import vn.travelbook.catalog.dto.Views.PropertyDetail;
import vn.travelbook.catalog.dto.Views.PropertySearchPage;
import vn.travelbook.catalog.repository.CatalogJdbc;
import vn.travelbook.catalog.service.CachedSearchService;
import vn.travelbook.catalog.service.PublicCatalogService;

@RestController
@RequestMapping("/api/v1")
class PublicCatalogController {

    private final PublicCatalogService catalog;
    private final CachedSearchService cachedSearch;

    PublicCatalogController(PublicCatalogService catalog, CachedSearchService cachedSearch) {
        this.catalog = catalog;
        this.cachedSearch = cachedSearch;
    }

    @GetMapping("/properties")
    PropertySearchPage search(@Valid @ParameterObject PropertySearch search) {
        return cachedSearch.search(search);
    }

    @GetMapping("/properties/{idOrSlug}")
    PropertyDetail get(@PathVariable String idOrSlug) {
        return catalog.get(idOrSlug);
    }

    @GetMapping("/locations")
    List<CatalogJdbc.Location> locations(
            @RequestParam(defaultValue = "") @Size(max = 100) String q,
            @RequestParam(defaultValue = "8") @Min(1) @Max(100) int limit) {
        return catalog.locations(q, limit);
    }

    @GetMapping("/amenities")
    List<CatalogJdbc.Amenity> amenities() {
        return catalog.amenities();
    }
}
