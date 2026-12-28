#!/usr/bin/env bash
# Daily compressed MySQL backup script for Oracle Cloud / Docker Compose production deployments.
# Retains the last 14 days of backups automatically.
#
# Usage (from project root):
#   chmod +x scripts/backup-db.sh
#   ./scripts/backup-db.sh
#
# Example daily cron at 02:00 UTC (crontab -e):
#   0 2 * * * cd /home/ubuntu/InventoryTrackingApp && ./scripts/backup-db.sh >> /var/log/inventory-backup.log 2>&1

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%d-%H%M%S)"

if [ ! -f .env ]; then
  echo "[ERROR] .env file not found in $(pwd)" >&2
  exit 1
fi

# Load DB_NAME and DB_ROOT_PASSWORD from .env safely
set -a
# shellcheck disable=SC1091
source .env
set +a

DB_NAME="${DB_NAME:-inventory_tracking}"
mkdir -p "$BACKUP_DIR"
OUT_FILE="$BACKUP_DIR/${DB_NAME}-${TIMESTAMP}.sql.gz"

docker compose -f docker-compose.prod.yml exec -T db \
  sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump --single-transaction --quick --routines --triggers -uroot "$MYSQL_DATABASE"' \
  | gzip -9 > "$OUT_FILE"

chmod 600 "$OUT_FILE"
find "$BACKUP_DIR" -name "${DB_NAME}-*.sql.gz" -type f -mtime "+${RETENTION_DAYS}" -delete

echo "[OK] Backup written to $OUT_FILE ($(du -h "$OUT_FILE" | cut -f1))"
