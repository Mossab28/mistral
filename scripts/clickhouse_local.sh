#!/usr/bin/env bash
# Démarre un ClickHouse local (binaire officiel) sur le port HTTP ${CH_PORT:-8123}. Utile si ClickHouse Cloud n'est pas encore prêt.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$ROOT/.vendor/clickhouse"
if [ ! -x "$BIN" ]; then mkdir -p "$ROOT/.vendor" && (cd "$ROOT/.vendor" && curl -sSL https://clickhouse.com/ | sh); fi
DIR="$ROOT/var/ch"; mkdir -p "$DIR/data"; touch "$DIR/data/status"
PORT="${CH_PORT:-8123}"
cd "$DIR"
exec "$BIN" server -- --skip_binary_checksum_checks=1 --http_port="$PORT" --tcp_port=$((PORT+1)) \
  --mysql_port=0 --postgresql_port=0 --interserver_http_port=$((PORT+2)) --path="$DIR/data/" \
  --logger.log="$DIR/ch.log" --logger.errorlog="$DIR/err.log" --listen_host=127.0.0.1
