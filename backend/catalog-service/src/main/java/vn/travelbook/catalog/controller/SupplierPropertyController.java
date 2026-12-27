package vn.travelbook.catalog.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.catalog.dto.PropertyInput;
import vn.travelbook.catalog.dto.RoomTypeInput;
import vn.travelbook.catalog.dto.Views.ManagedProperty;
import vn.travelbook.catalog.dto.Views.ManagedPropertySummary;
import vn.travelbook.catalog.dto.Views.ManagedRoomType;
import vn.travelbook.catalog.model.PropertyStatus;
import vn.travelbook.catalog.service.SupplierPropertyService;
import vn.travelbook.common.security.CurrentUser;
import vn.travelbook.common.web.CursorPage;

@RestController
@RequestMapping("/api/v1/supplier/properties")
class SupplierPropertyController {

    private final SupplierPropertyService service;

    SupplierPropertyController(SupplierPropertyService service) {
        this.service = service;
    }

    @GetMapping
    CursorPage<ManagedPropertySummary> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) PropertyStatus status,
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit) {
        return service.list(CurrentUser.from(jwt), status, cursor, limit);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ManagedProperty create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PropertyInput input) {
        return service.create(CurrentUser.from(jwt), input);
    }

    @GetMapping("/{id}")
    ManagedProperty get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.get(CurrentUser.from(jwt), id);
    }

    @PutMapping("/{id}")
    ManagedProperty update(
            @AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody PropertyInput input) {
        return service.update(CurrentUser.from(jwt), id, input);
    }

    @PostMapping("/{id}/submit")
    ManagedProperty submit(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.submit(CurrentUser.from(jwt), id);
    }

    @PostMapping("/{id}/room-types")
    @ResponseStatus(HttpStatus.CREATED)
    ManagedRoomType createRoomType(
            @AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody RoomTypeInput input) {
        return service.createRoomType(CurrentUser.from(jwt), id, input);
    }

    @PutMapping("/{id}/room-types/{roomTypeId}")
    ManagedRoomType updateRoomType(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @PathVariable Long roomTypeId,
            @Valid @RequestBody RoomTypeInput input) {
        return service.updateRoomType(CurrentUser.from(jwt), id, roomTypeId, input);
    }
}
