#!/bin/sh
set -e

CONFIG_FILE="${MOSQUITTO_CONFIG_FILE:-/mosquitto/config/mosquitto.conf}"

if [ ! -f "$CONFIG_FILE" ]; then
  echo "Configuration file '$CONFIG_FILE' not found." >&2
  exit 1
fi

DATA_DIR="$(grep -E '^persistence_location' "$CONFIG_FILE" | awk '{print $2}')"
if [ -n "$DATA_DIR" ]; then
  mkdir -p "$DATA_DIR"
fi

exec /usr/sbin/mosquitto -c "$CONFIG_FILE"