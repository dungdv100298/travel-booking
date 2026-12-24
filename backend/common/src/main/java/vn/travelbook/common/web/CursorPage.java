package vn.travelbook.common.web;

import java.util.List;
import java.util.function.ToLongFunction;

public record CursorPage<T>(List<T> items, String nextCursor) {

    /** {@code rows} được đọc dư một dòng so với {@code limit} để biết còn trang sau hay không. */
    public static <T> CursorPage<T> of(List<T> rows, int limit, ToLongFunction<T> id) {
        if (rows.size() <= limit) {
            return new CursorPage<>(rows, null);
        }
        List<T> items = rows.subList(0, limit);
        return new CursorPage<>(items, Cursors.encode(id.applyAsLong(items.getLast())));
    }
}
