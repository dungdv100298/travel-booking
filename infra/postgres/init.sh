#!/bin/sh
# Chạy một lần khi volume còn trống: mỗi service một database và một tài khoản riêng.
set -eu

create() {
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -v name="$1" -v password="$2" <<'SQL'
CREATE USER :"name" PASSWORD :'password';
CREATE DATABASE :"name" OWNER :"name";
REVOKE CONNECT ON DATABASE :"name" FROM PUBLIC;
SQL
}

create users "$USERS_DB_PASSWORD"
create catalog "$CATALOG_DB_PASSWORD"
create booking "$BOOKING_DB_PASSWORD"
create payment "$PAYMENT_DB_PASSWORD"
create notification "$NOTIFICATION_DB_PASSWORD"
create keycloak "$KEYCLOAK_DB_PASSWORD"
