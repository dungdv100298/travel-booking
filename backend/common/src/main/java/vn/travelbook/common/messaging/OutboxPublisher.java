package vn.travelbook.common.messaging;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Đọc outbox theo thứ tự và gửi lên Kafka. Advisory lock của PostgreSQL bảo đảm mỗi lúc chỉ một instance
 * chạy; lock gắn với kết nối nên tự nhả khi instance chết. Không mở transaction trong lúc chờ Kafka.
 */
public class OutboxPublisher {

    private static final Logger log = LoggerFactory.getLogger(OutboxPublisher.class);
    private static final long LOCK_ID = 7_261_001L;
    private static final int BATCH = 200;

    private record Row(long id, String topic, String key, String body) {}

    private final DataSource dataSource;
    private final KafkaTemplate<String, String> kafka;

    OutboxPublisher(DataSource dataSource, KafkaTemplate<String, String> kafka) {
        this.dataSource = dataSource;
        this.kafka = kafka;
    }

    @Scheduled(fixedDelayString = "${travelbook.outbox.poll-interval:500ms}")
    public void publishPending() {
        try (Connection connection = dataSource.getConnection()) {
            if (!queryBoolean(connection, "SELECT pg_try_advisory_lock(" + LOCK_ID + ")")) {
                return;
            }
            try {
                boolean more = true;
                while (more) {
                    more = publishBatch(connection);
                }
            } finally {
                queryBoolean(connection, "SELECT pg_advisory_unlock(" + LOCK_ID + ")");
            }
        } catch (SQLException e) {
            log.warn("Không đọc được outbox, thử lại ở lượt sau: {}", e.getMessage());
        }
    }

    /** Trả về true khi có thể còn event để gửi tiếp. */
    private boolean publishBatch(Connection connection) throws SQLException {
        List<Row> rows = read(connection);
        List<CompletableFuture<?>> sends = new ArrayList<>(rows.size());
        for (Row row : rows) {
            sends.add(send(row));
        }
        // Chỉ đánh dấu phần đầu liên tục đã gửi được, để event lỗi được gửi lại trước các event sau nó.
        int sent = 0;
        try {
            for (CompletableFuture<?> send : sends) {
                send.get(30, TimeUnit.SECONDS);
                sent++;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("Gửi event outbox id={} thất bại, thử lại ở lượt sau: {}", rows.get(sent).id(), e.getMessage());
        }
        if (sent > 0) {
            markPublished(connection, rows.subList(0, sent));
        }
        return sent == BATCH;
    }

    private CompletableFuture<?> send(Row row) {
        try {
            return kafka.send(row.topic(), row.key(), row.body());
        } catch (RuntimeException e) {
            return CompletableFuture.failedFuture(e);
        }
    }

    private static List<Row> read(Connection connection) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT id, topic, message_key, body FROM outbox WHERE published_at IS NULL ORDER BY id LIMIT ?")) {
            statement.setInt(1, BATCH);
            List<Row> rows = new ArrayList<>();
            try (ResultSet rs = statement.executeQuery()) {
                while (rs.next()) {
                    rows.add(new Row(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4)));
                }
            }
            return rows;
        }
    }

    private static void markPublished(Connection connection, List<Row> rows) throws SQLException {
        try (PreparedStatement statement =
                connection.prepareStatement("UPDATE outbox SET published_at = now() WHERE id = ANY (?)")) {
            statement.setArray(1, connection.createArrayOf("bigint", rows.stream().map(Row::id).toArray()));
            statement.executeUpdate();
        }
    }

    private static boolean queryBoolean(Connection connection, String sql) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(sql);
                ResultSet rs = statement.executeQuery()) {
            return rs.next() && rs.getBoolean(1);
        }
    }
}
