# syntax=docker/dockerfile:1
# Dùng chung cho mọi service: docker build --build-arg MODULE=booking-service backend/

# Không phụ thuộc MODULE nên chỉ chạy một lần khi build cả 7 image.
FROM eclipse-temurin:25-jdk-alpine AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,id=travelbook-m2,target=/root/.m2 ./mvnw -q -B -DskipTests package

FROM eclipse-temurin:25-jre-alpine AS layers
ARG MODULE
WORKDIR /layers
COPY --from=build /src/${MODULE}/target/${MODULE}-*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination extracted

FROM eclipse-temurin:25-jre-alpine
RUN addgroup -S app && adduser -S -G app app
WORKDIR /app
# Từ ít đổi đến hay đổi: sửa code chỉ làm thay layer cuối.
COPY --from=layers /layers/extracted/dependencies/ ./
COPY --from=layers /layers/extracted/spring-boot-loader/ ./
COPY --from=layers /layers/extracted/snapshot-dependencies/ ./
COPY --from=layers /layers/extracted/application/ ./
USER app
ENV SERVER_ADDRESS=0.0.0.0 \
    SERVER_PORT=8080 \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=50 -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError"
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --start-interval=2s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${SERVER_PORT}/actuator/health/readiness"
ENTRYPOINT ["java", "-jar", "app.jar"]
