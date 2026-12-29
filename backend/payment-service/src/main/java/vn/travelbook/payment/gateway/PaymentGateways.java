package vn.travelbook.payment.gateway;

import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;

/** Các cổng đang bật ở môi trường này; có thể không có cổng nào. */
@Component
public class PaymentGateways {

    private final List<PaymentGateway> gateways;

    PaymentGateways(List<PaymentGateway> gateways) {
        this.gateways = gateways;
    }

    public Optional<PaymentGateway> find(String method) {
        return gateways.stream().filter(g -> g.method().equalsIgnoreCase(method)).findFirst();
    }
}
