package vn.travelbook.catalog.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.catalog.dto.Views.ManagedProperty;
import vn.travelbook.catalog.dto.Views.ManagedPropertySummary;
import vn.travelbook.catalog.model.PropertyStatus;
import vn.travelbook.catalog.service.ReviewService;
import vn.travelbook.common.security.CurrentUser;
import vn.travelbook.common.web.CursorPage;

@RestController
@RequestMapping("/api/v1/admin/properties")
class ReviewController {

    record ApproveRequest(@NotNull Long version) {}

    record RejectRequest(@NotNull Long version, @NotBlank @Size(min = 10, max = 1000) String reason) {}

    private final ReviewService service;

    ReviewController(ReviewService service) {
        this.service = service;
    }

    @GetMapping
    CursorPage<ManagedPropertySummary> list(
            @RequestParam(required = false) PropertyStatus status,
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit) {
        return service.list(status, cursor, limit);
    }

    @GetMapping("/{id}")
    ManagedProperty get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping("/{id}/approve")
    ManagedProperty approve(
            @AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody ApproveRequest request) {
        return service.approve(CurrentUser.from(jwt), id, request.version());
    }

    @PostMapping("/{id}/reject")
    ManagedProperty reject(
            @AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody RejectRequest request) {
        return service.reject(CurrentUser.from(jwt), id, request.version(), request.reason());
    }
}
