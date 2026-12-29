package vn.travelbook.payment.gateway.simulator;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import vn.travelbook.payment.gateway.PaymentGateway;
import vn.travelbook.payment.gateway.Signatures;

class SimulatorGateway implements PaymentGateway {

    static final String SIGNATURE = "signature";

    private static final Logger log = LoggerFactory.getLogger(SimulatorGateway.class);

    private final SimulatorConfig.Settings settings;

    SimulatorGateway(SimulatorConfig.Settings settings) {
        this.settings = settings;
    }

    @Override
    public String method() {
        return "SIMULATOR";
    }

    @Override
    public String redirectUrl(Order order) {
        return settings.publicUrl() + "/simulator?" + signedQuery(Map.of(
                "txnRef", order.txnRef(),
                "amount", Long.toString(order.amount()),
                "description", order.description(),
                "expiresAt", order.expiresAt().toString(),
                "returnUrl", order.returnUrl()));
    }

    String signedQuery(Map<String, String> params) {
        return Signatures.query(params) + "&" + SIGNATURE + "=" + Signatures.sign(params, settings.secret());
    }

    boolean isSigned(Map<String, String> params) {
        Map<String, String> unsigned = new LinkedHashMap<>(params);
        String signature = unsigned.remove(SIGNATURE);
        return Signatures.matches(unsigned, settings.secret(), signature);
    }

    @Override
    public Optional<Notice> verify(Map<String, String> params) {
        if (!isSigned(params) || !params.containsKey("result")) {
            return Optional.empty();
        }
        boolean succeeded = params.get("result").equals("SUCCESS");
        return Optional.of(new Notice(
                params.get("txnRef"),
                Long.parseLong(params.get("amount")),
                params.get("gatewayTxnId"),
                succeeded,
                succeeded ? null : "Thẻ của bạn bị ngân hàng từ chối"));
    }

    @Override
    public String signatureParam() {
        return SIGNATURE;
    }

    @Override
    public RefundResult refund(RefundOrder order) {
        log.info("Cổng giả lập hoàn {} đồng cho giao dịch {}", order.amount(), order.gatewayTxnId());
        return RefundResult.SUCCEEDED;
    }
}
