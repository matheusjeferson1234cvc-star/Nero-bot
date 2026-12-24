#!/bin/sh
set -e

if [ -z "${LAVALINK_SERVER_PASSWORD:-}" ]; then
    echo "[railway-entrypoint] FATAL: LAVALINK_SERVER_PASSWORD is empty." >&2
    exit 1
fi

mem_max=$(cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null || echo max)
case "$mem_max" in
    ''|max|*[!0-9]*) mem_mb="" ;;
    *) mem_mb=$((mem_max / 1024 / 1024)) ;;
esac

if [ -n "$mem_mb" ] && [ "$mem_mb" -gt 128 ] && [ "$mem_mb" -lt 262144 ]; then
    heap_mb=$((mem_mb * 70 / 100))
    JAVA_OPTS="-Xmx${heap_mb}m -Xms$((heap_mb / 4))m -XX:+UseG1GC ${JAVA_OPTS:-}"
    echo "[railway-entrypoint] cgroup memory=${mem_mb}MiB heap=${heap_mb}MiB"
else
    JAVA_OPTS="-XX:MaxRAMPercentage=70 -XX:+UseG1GC ${JAVA_OPTS:-}"
    echo "[railway-entrypoint] no usable cgroup memory limit; MaxRAMPercentage=70"
fi

echo "[railway-entrypoint] port=${PORT:-8080} plugins=$(ls /opt/Lavalink/plugins 2>/dev/null | tr '\n' ' ')"

exec java $JAVA_OPTS -jar /opt/Lavalink/Lavalink.jar
