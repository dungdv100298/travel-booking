package vn.travelbook.booking.controller;

import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.booking.service.InventoryService;
import vn.travelbook.booking.service.InventoryService.SupplierInventory;
import vn.travelbook.booking.service.InventoryService.UpdateInventoryRequest;
import vn.travelbook.common.security.CurrentUser;

@RestController
@RequestMapping("/api/v1/supplier/room-types/{roomTypeId}/inventory")
class InventoryController {

    private final InventoryService service;

    InventoryController(InventoryService service) {
        this.service = service;
    }

    @GetMapping
    SupplierInventory get(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomTypeId,
            @RequestParam LocalDate from,
            @RequestParam LocalDate to) {
        return service.get(CurrentUser.from(jwt).id(), roomTypeId, from, to);
    }

    @PutMapping
    SupplierInventory update(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomTypeId,
            @Valid @RequestBody UpdateInventoryRequest request) {
        return service.update(CurrentUser.from(jwt).id(), roomTypeId, request);
    }
}
