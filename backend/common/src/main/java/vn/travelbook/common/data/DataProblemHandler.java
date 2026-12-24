package vn.travelbook.common.data;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import vn.travelbook.common.web.Problems;

@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DataProblemHandler {

    private static final Logger log = LoggerFactory.getLogger(DataProblemHandler.class);

    private final Problems problems;

    DataProblemHandler(Problems problems) {
        this.problems = problems;
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handleVersion(OptimisticLockingFailureException e) {
        HttpStatus status = HttpStatus.CONFLICT;
        return ResponseEntity.status(status)
                .body(problems.create(status, "VERSION_CONFLICT", "Dữ liệu vừa được người khác sửa, vui lòng tải lại"));
    }

    /** Chờ khóa quá lock_timeout, hoặc deadlock. */
    @ExceptionHandler({PessimisticLockingFailureException.class, QueryTimeoutException.class})
    ResponseEntity<ProblemDetail> handleBusy(Exception e) {
        log.warn("Không lấy được khóa: {}", e.getMessage());
        return unavailable("RESOURCE_BUSY", "Có nhiều người đang thao tác cùng lúc, vui lòng thử lại sau ít giây");
    }

    @ExceptionHandler({CannotGetJdbcConnectionException.class, CannotCreateTransactionException.class})
    ResponseEntity<ProblemDetail> handleDatabaseDown(Exception e) {
        log.error("Không lấy được kết nối database", e);
        return unavailable("SERVICE_UNAVAILABLE", "Hệ thống đang bận, vui lòng thử lại");
    }

    private ResponseEntity<ProblemDetail> unavailable(String code, String detail) {
        HttpStatus status = HttpStatus.SERVICE_UNAVAILABLE;
        return ResponseEntity.status(status)
                .header(HttpHeaders.RETRY_AFTER, "1")
                .body(problems.create(status, code, detail));
    }
}
