package vn.travelbook.common.web;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class ProblemHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ProblemHandler.class);

    private final Problems problems;

    ProblemHandler(Problems problems) {
        this.problems = problems;
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handleApi(ApiException e) {
        ProblemDetail problem = problems.create(e.status(), e.code(), e.getMessage());
        e.properties().forEach(problem::setProperty);
        return ResponseEntity.status(e.status()).body(problem);
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handleDenied(AccessDeniedException e) {
        return body(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handleUnauthenticated(AuthenticationException e) {
        return body(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Bạn cần đăng nhập để tiếp tục");
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handleUnexpected(Exception e) {
        log.error("Lỗi ngoài dự kiến", e);
        return body(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Có lỗi xảy ra, vui lòng thử lại sau");
    }

    private ResponseEntity<ProblemDetail> body(HttpStatus status, String code, String detail) {
        return ResponseEntity.status(status).body(problems.create(status, code, detail));
    }

    /** Mọi lỗi của Spring MVC đi qua đây. */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception ex, Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        HttpStatus status = HttpStatus.valueOf(statusCode.value());
        ProblemDetail problem = switch (status) {
            case BAD_REQUEST -> {
                ProblemDetail p = problems.create(status, "VALIDATION_ERROR", "Dữ liệu không hợp lệ");
                List<ApiException.FieldError> errors = fieldErrors(ex);
                if (!errors.isEmpty()) {
                    p.setProperty("errors", errors);
                }
                yield p;
            }
            case NOT_FOUND -> problems.create(status, "NOT_FOUND", "Không tìm thấy địa chỉ này");
            case SERVICE_UNAVAILABLE ->
                problems.create(status, "SERVICE_UNAVAILABLE", "Hệ thống đang bận, vui lòng thử lại");
            default -> problems.create(status, status.name(), "Yêu cầu không được hỗ trợ");
        };
        return super.handleExceptionInternal(ex, problem, headers, statusCode, request);
    }

    private static List<ApiException.FieldError> fieldErrors(Exception ex) {
        return switch (ex) {
            case MethodArgumentNotValidException e ->
                e.getBindingResult().getAllErrors().stream()
                        .map(error -> error instanceof FieldError f
                                ? new ApiException.FieldError(
                                        f.getField(), f.isBindingFailure() ? "Giá trị không hợp lệ" : f.getDefaultMessage())
                                : new ApiException.FieldError(error.getObjectName(), error.getDefaultMessage()))
                        .toList();
            case HandlerMethodValidationException e ->
                e.getParameterValidationResults().stream()
                        .flatMap(result -> result instanceof ParameterErrors nested
                                ? nested.getFieldErrors().stream()
                                        .map(f -> new ApiException.FieldError(f.getField(), f.getDefaultMessage()))
                                : result.getResolvableErrors().stream()
                                        .map(r -> new ApiException.FieldError(
                                                result.getMethodParameter().getParameterName(), r.getDefaultMessage())))
                        .toList();
            case MissingServletRequestParameterException e ->
                List.of(new ApiException.FieldError(e.getParameterName(), "Không được để trống"));
            case MissingRequestHeaderException e ->
                List.of(new ApiException.FieldError(e.getHeaderName(), "Không được để trống"));
            case MethodArgumentTypeMismatchException e ->
                List.of(new ApiException.FieldError(e.getName(), "Giá trị không hợp lệ"));
            case TypeMismatchException e ->
                List.of(new ApiException.FieldError(String.valueOf(e.getPropertyName()), "Giá trị không hợp lệ"));
            default -> List.of();
        };
    }
}
