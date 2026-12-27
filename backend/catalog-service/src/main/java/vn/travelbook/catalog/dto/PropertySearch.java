package vn.travelbook.catalog.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;
import vn.travelbook.catalog.model.CancellationPolicy;
import vn.travelbook.catalog.model.PropertyType;

public record PropertySearch(
        @Size(max = 100) String city,
        @Size(max = 100) String q,
        List<PropertyType> type,
        List<@Min(1) @Max(5) Integer> starRating,
        @Size(max = 50) List<String> amenities,
        List<CancellationPolicy> cancellationPolicy,
        @Min(0) Long minPrice,
        @Min(0) Long maxPrice,
        Sort sort,
        @Min(1) @Max(500) Integer page,
        @Min(1) @Max(50) Integer size) {

    public enum Sort {
        RECOMMENDED,
        PRICE_ASC,
        PRICE_DESC
    }

    public PropertySearch {
        sort = sort == null ? Sort.RECOMMENDED : sort;
        page = page == null ? 1 : page;
        size = size == null ? 20 : size;
    }
}
