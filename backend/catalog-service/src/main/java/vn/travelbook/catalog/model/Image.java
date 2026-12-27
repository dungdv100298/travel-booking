package vn.travelbook.catalog.model;

import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@Embeddable
public record Image(
        @NotNull @Size(max = 1000) @Pattern(regexp = "https://[^\\s\"'<>]+", message = "Phải là URL https") String url,
        @Size(max = 200) String caption) {}
