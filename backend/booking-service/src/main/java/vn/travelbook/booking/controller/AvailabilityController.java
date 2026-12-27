package vn.travelbook.booking.controller;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.booking.model.StayPeriod;
import vn.travelbook.booking.service.AvailabilityService;
import vn.travelbook.booking.service.AvailabilityService.PropertyAvailability;
import vn.travelbook.booking.service.AvailabilityService.PublicCalendar;

@RestController
@RequestMapping("/api/v1")
class AvailabilityController {

    private final AvailabilityService service;
    private final Clock clock;

    AvailabilityController(AvailabilityService service, Clock clock) {
        this.service = service;
        this.clock = clock;
    }

    @GetMapping("/availability")
    List<PropertyAvailability> availability(
            @RequestParam @Size(min = 1, max = 50) List<Long> propertyIds,
            @RequestParam LocalDate checkIn,
            @RequestParam LocalDate checkOut,
            @RequestParam(defaultValue = "1") @Min(1) @Max(10) int rooms,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100) int adults,
            @RequestParam(defaultValue = "0") @Min(0) @Max(100) int children) {
        return service.availability(propertyIds, StayPeriod.of(checkIn, checkOut, clock), rooms, adults, children);
    }

    @GetMapping("/room-types/{id}/calendar")
    PublicCalendar calendar(@PathVariable Long id, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        return service.calendar(id, from, to);
    }
}
