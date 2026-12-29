package vn.travelbook.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.util.UriComponentsBuilder;
import vn.travelbook.payment.gateway.Signatures;

class PaymentFlowTest extends IntegrationTest {

    @Test
    void createsAttemptWithAmountFromBookingService() {
        long booking = pendingBooking();

        Response response = pay(client, booking, "key-12345");

        assertThat(response.status()).isEqualTo(200);
        var query = UriComponentsBuilder.fromUriString(response.json("$.redirectUrl")).build().getQueryParams();
        assertThat(query.getFirst("amount")).isEqualTo(Long.toString(AMOUNT));
        assertThat(java.net.URLDecoder.decode(query.getFirst("returnUrl"), java.nio.charset.StandardCharsets.UTF_8))
                .isEqualTo("http://localhost:3100/checkout/" + booking + "?payment=return");
        assertThat(BOOKING_TOKENS.get(booking)).isEqualTo("Bearer token-cua-khach");
        assertThat(getPayment(client, booking)).satisfies(p -> {
            assertThat(p.<String>json("$.status")).isEqualTo("PENDING");
            assertThat(p.<String>json("$.lastAttempt.status")).isEqualTo("PENDING");
        });
        assertThat(getPayment(UUID.randomUUID(), booking).status()).isEqualTo(404);
    }

    @Test
    void sameIdempotencyKeyCreatesOneAttempt() throws Exception {
        long booking = pendingBooking();

        List<String> refs = race(20, () -> txnRef(pay(client, booking, "cung-mot-key")));

        assertThat(refs.stream().distinct()).hasSize(1);
        assertThat(txnRef(pay(client, booking, "key-khac-1"))).isNotEqualTo(refs.getFirst());
    }

    @ParameterizedTest
    @CsvSource({
        "CANCELLED, INSTANT, , BOOKING_NOT_PAYABLE",
        "REFUNDED, INSTANT, , BOOKING_NOT_PAYABLE",
        "CONFIRMED, INSTANT, , ALREADY_PAID",
        "PENDING, INSTANT, 30, BOOKING_NOT_PAYABLE",
        "PENDING, MANUAL, 900, MANUAL_CONFIRMATION_UNSUPPORTED",
    })
    void refusesBookingThatCannotBePaid(String status, String mode, Integer secondsLeft, String code) {
        long booking = booking(status, mode, secondsLeft == null ? null : Instant.now().plusSeconds(secondsLeft));

        assertThat(pay(client, booking, "key-12345")).returns(409, Response::status).returns(code, Response::code);
        assertThat(getPayment(client, booking).status()).isEqualTo(404);
    }

    @Test
    void reportsMissingBookingAndDeadBookingService() {
        assertThat(pay(client, 1, "key-12345").status()).isEqualTo(404);
        assertThat(pay(client, brokenBooking(), "key-12345"))
                .returns(503, Response::status)
                .returns("BOOKING_UNAVAILABLE", Response::code);
    }

    @Test
    void repeatedAndConcurrentNoticesRecordMoneyOnce() throws Exception {
        long booking = pendingBooking();
        String txnRef = startAttempt(booking);

        List<String> replies = race(20, () -> notifyPaid(txnRef));

        assertThat(replies).filteredOn("00"::equals).hasSize(1);
        assertThat(replies).filteredOn("02"::equals).hasSize(19);
        assertThat(notifyPaid(txnRef)).isEqualTo("02");
        assertThat(events(booking, "PaymentCompleted")).isEqualTo(1);
        assertThat(getPayment(client, booking).<String>json("$.status")).isEqualTo("COMPLETED");
        assertThat(pay(client, booking, "key-12345").code()).isEqualTo("ALREADY_PAID");
    }

    @Test
    void untrustedNoticesChangeNothing() {
        long booking = pendingBooking();
        String txnRef = startAttempt(booking);
        Map<String, String> valid = notice(txnRef, AMOUNT, "FAILED");
        Map<String, String> forged = new HashMap<>(valid);
        forged.put("result", "SUCCESS");
        Map<String, String> cheap = notice(txnRef, 1000, "SUCCESS");
        Map<String, String> unknown = notice("TBkhong-co", AMOUNT, "SUCCESS");

        assertThat(notifyWith(forged, Signatures.sign(valid, SECRET))).isEqualTo("97");
        assertThat(notifyWith(forged, Signatures.sign(forged, "khoa-khac"))).isEqualTo("97");
        assertThat(notifyWith(cheap, Signatures.sign(cheap, SECRET))).isEqualTo("04");
        assertThat(notifyWith(unknown, Signatures.sign(unknown, SECRET))).isEqualTo("01");

        assertThat(getPayment(client, booking).<String>json("$.lastAttempt.status")).isEqualTo("PENDING");
        assertThat(events(booking, "PaymentCompleted")).isZero();
        assertThat(jdbc.sql("SELECT result FROM gateway_message WHERE txn_ref = ?").param(txnRef).query(String.class).list())
                .containsExactly("WRONG_AMOUNT");
        assertThat(jdbc.sql("SELECT count(*) FROM gateway_message WHERE params ->> 'signature' IS NOT NULL")
                .query(Long.class).single()).isZero();
    }

    @Test
    void clientCanRetryAfterFailure() {
        long booking = pendingBooking();
        String first = startAttempt(booking);

        assertThat(notifyFailed(first)).isEqualTo("00");
        assertThat(getPayment(client, booking)).satisfies(p -> {
            assertThat(p.<String>json("$.lastAttempt.status")).isEqualTo("FAILED");
            assertThat(p.<String>json("$.lastAttempt.failureReason")).isEqualTo("Thẻ của bạn bị ngân hàng từ chối");
        });

        assertThat(notifyPaid(startAttempt(booking))).isEqualTo("00");
        assertThat(getPayment(client, booking)).satisfies(p -> {
            assertThat(p.<String>json("$.status")).isEqualTo("COMPLETED");
            assertThat(p.<String>json("$.lastAttempt.status")).isEqualTo("SUCCEEDED");
        });
    }

    @Test
    void moneyReceivedWinsOverEarlierFailureButNotTheOtherWay() {
        long booking = pendingBooking();
        String txnRef = startAttempt(booking);

        assertThat(notifyFailed(txnRef)).isEqualTo("00");
        assertThat(notifyPaid(txnRef)).isEqualTo("00");
        assertThat(notifyFailed(txnRef)).isEqualTo("02");

        assertThat(getPayment(client, booking).<String>json("$.status")).isEqualTo("COMPLETED");
        assertThat(events(booking, "PaymentCompleted")).isEqualTo(1);
    }

    @Test
    void simulatorSendsSignedNoticeAndReturnsClient() throws Exception {
        long booking = pendingBooking();
        URI redirect = URI.create(pay(client, booking, "key-12345").json("$.redirectUrl"));
        String query = redirect.getRawQuery();

        assertThat(send(get(URI.create("/simulator?" + query))).status()).isEqualTo(200);
        assertThat(send(get(URI.create("/simulator?" + query.replace("amount=" + AMOUNT, "amount=1")))).status()).isEqualTo(400);

        MockHttpServletResponse paid = mvc.perform(post(URI.create("/simulator?" + query + "&action=SUCCESS"))).andReturn().getResponse();
        assertThat(paid.getStatus()).isEqualTo(303);
        assertThat(paid.getHeader("Location")).isEqualTo("http://localhost:3100/checkout/" + booking + "?payment=return");

        String txnRef = UriComponentsBuilder.fromUri(redirect).build().getQueryParams().getFirst("txnRef");
        await().atMost(Duration.ofSeconds(5)).until(() -> IPN_CALLS.stream().anyMatch(q -> q.contains(txnRef)));
        String ipn = IPN_CALLS.stream().filter(q -> q.contains(txnRef)).findFirst().orElseThrow();
        Map<String, String> params = new HashMap<>(
                UriComponentsBuilder.fromUriString("?" + ipn).build().getQueryParams().toSingleValueMap());
        String signature = params.remove("signature");
        assertThat(notifyWith(params, signature)).isEqualTo("00");
    }

    private static <T> List<T> race(int threads, Supplier<T> task) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            List<Callable<T>> tasks = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                tasks.add(task::get);
            }
            List<T> results = new ArrayList<>();
            for (Future<T> future : pool.invokeAll(tasks)) {
                results.add(future.get());
            }
            return results;
        }
    }
}
