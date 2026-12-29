package vn.travelbook.payment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreatePaymentRequest(@NotNull Long bookingId, @NotBlank String method) {}
