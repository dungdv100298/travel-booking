#!/usr/bin/env bash
# Chạy các service trên máy dev: ./dev.sh build | start | stop | status
# Hạ tầng phải chạy trước: docker compose -f ../infra/compose.yaml up -d
set -euo pipefail
cd "$(dirname "$0")"

SERVICES="user-service:8101 catalog-service:8102 booking-service:8103 payment-service:8104 search-service:8105 notification-service:8106 api-gateway:8090"
RUN=.run

use_java25() {
  local want
  want=$(sed -n 's/^java=//p' .sdkmanrc)
  if [ -d "$HOME/.sdkman/candidates/java/$want" ]; then
    export JAVA_HOME="$HOME/.sdkman/candidates/java/$want"
  fi
  JAVA="${JAVA_HOME:?Cần JAVA_HOME trỏ tới JDK 25}/bin/java"
}

# Chỉ nhận tiến trình do script này khởi động, tránh nhầm khi pid đã được cấp lại.
running() {
  [ -f "$RUN/$1.pid" ] && ps -p "$(cat "$RUN/$1.pid")" -o command= 2>/dev/null | grep -q "$RUN/$1.jar"
}

build() {
  ./mvnw -q -B -DskipTests package
}

start() {
  mkdir -p "$RUN"
  export SPRING_PROFILES_ACTIVE="${SPRING_PROFILES_ACTIVE:-dev}"
  export WEB_REVALIDATE_URL="${WEB_REVALIDATE_URL:-http://localhost:3100/api/internal/revalidate}"
  export REVALIDATE_SECRET="${REVALIDATE_SECRET:-travelbook-revalidate-dev-secret}"
  local entry name port
  for entry in $SERVICES; do
    name=${entry%%:*}
    if running "$name"; then
      echo "$name đang chạy"
      continue
    fi
    # Chạy trên bản sao để build lại không làm hỏng tiến trình đang chạy.
    cp "$name/target/$name-0.1.0-SNAPSHOT.jar" "$RUN/$name.jar"
    nohup "$JAVA" -Xmx256m -XX:+UseSerialGC -jar "$RUN/$name.jar" > "$RUN/$name.log" 2>&1 &
    echo $! > "$RUN/$name.pid"
  done
  for entry in $SERVICES; do
    name=${entry%%:*}
    port=${entry##*:}
    wait_ready "$name" "$port"
  done
}

wait_ready() {
  local _
  for _ in $(seq 90); do
    if curl -sf -o /dev/null "http://localhost:$2/actuator/health/readiness"; then
      echo "$1 sẵn sàng ở cổng $2"
      return
    fi
    if ! running "$1"; then
      echo "$1 đã dừng, xem backend/$RUN/$1.log" >&2
      exit 1
    fi
    sleep 1
  done
  echo "$1 chưa sẵn sàng sau 90 giây, xem backend/$RUN/$1.log" >&2
  exit 1
}

stop() {
  local entry name
  for entry in $SERVICES; do
    name=${entry%%:*}
    if running "$name"; then
      kill "$(cat "$RUN/$name.pid")"
      echo "Đã dừng $name"
    fi
  done
}

status() {
  local entry name
  for entry in $SERVICES; do
    name=${entry%%:*}
    if running "$name"; then
      echo "$name chạy, pid $(cat "$RUN/$name.pid"), cổng ${entry##*:}"
    else
      echo "$name không chạy"
    fi
  done
}

case "${1:-}" in
  build) use_java25; build ;;
  start) use_java25; [ -f api-gateway/target/api-gateway-0.1.0-SNAPSHOT.jar ] || build; start ;;
  stop) stop ;;
  status) status ;;
  *) echo "Dùng: $0 build | start | stop | status" >&2; exit 2 ;;
esac
