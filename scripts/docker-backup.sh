#!/bin/bash
# Chạy trong dịch vụ "backup" của docker-compose.yml: sao lưu database ra backups/, giữ KEEP bản
# tự động mới nhất. Gọi bằng: docker compose run --rm backup   (deploy.sh, npm run docker tự gọi)
set -euo pipefail
KEEP=30
umask 077
file="/backups/auto-$(date +%Y%m%d-%H%M%S).dump"

# Ghi ra tệp tạm rồi mới đổi tên: bản sao lưu dở dang không bao giờ mang tên hợp lệ.
trap 'rm -f "$file.partial"' EXIT
pg_dump -Fc -f "$file.partial"
mv "$file.partial" "$file"
echo "Đã sao lưu: backups/${file##*/}"

find /backups -maxdepth 1 -name 'auto-????????-??????.dump' | sort -r | tail -n +$((KEEP + 1)) | xargs -r rm -f --
