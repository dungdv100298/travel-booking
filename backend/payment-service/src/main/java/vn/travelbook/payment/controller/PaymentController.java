package vn.travelbook.payment.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.common.security.CurrentUser;
import vn.travelbook.payment.dto.CreatePaymentRequest;
import vn.travelbook.payment.dto.PaymentViews.PaymentRedirect;
import vn.travelbook.payment.dto.PaymentViews.PaymentView;
import vn.travelbook.payment.service.PaymentService;

@RestController
@RequestMapping("/api/v1/payments")
class PaymentController {

    private final PaymentService service;

    PaymentController(PaymentService service) {
        this.service = service;
    }

    @PostMapping
    PaymentRedirect create(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") @Pattern(regexp = "[A-Za-z0-9_-]{8,100}") String idempotencyKey,
            @Valid @RequestBody CreatePaymentRequest request) {
        return service.create(CurrentUser.from(jwt).id(), jwt.getTokenValue(), idempotencyKey, request);
    }

    @GetMapping
    PaymentView get(@AuthenticationPrincipal Jwt jwt, @RequestParam Long bookingId) {
        return service.get(CurrentUser.from(jwt).id(), bookingId);
    }
}
