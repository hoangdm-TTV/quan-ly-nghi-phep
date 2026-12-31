#!/usr/bin/env bash
# Cài đặt và cập nhật trên máy chủ Linux; chỉ cần Docker, không cần Node.js.
#
#   bash deploy.sh                        Lần đầu và mỗi lần cập nhật code / .env.
#   bash deploy.sh backups/<tên>.dump     Lần đầu, nạp dữ liệu có sẵn (từ chối nếu database đã có dữ liệu).
#
# Trình tự: build -> bật DB -> sao lưu -> migrate -> thay app. Lỗi ở đâu dừng ở đó, bản đang chạy giữ nguyên.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
umask 077

say() { printf '\n==> %s\n' "$*"; }
die() { printf '\nLỖI: %s\n' "$*" >&2; exit 1; }
random() { head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
has() { grep -qE "^$1=." .env; }
get() { sed -nE "s/^$1=//p" .env | tail -n 1; }
put() { sed -i "/^$1=\$/d" .env; printf '%s=%s\n' "$1" "$2" >> .env; echo "    .env: thêm $1"; }
port_busy() { (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; }
free_port() { local p=$1; while port_busy "$p"; do p=$((p + 1)); done; echo "$p"; }

dump="${1:-}"
[ -z "$dump" ] || [ -f "$dump" ] || die "Không thấy file $dump"

command -v docker > /dev/null || die "Chưa có Docker. Cài bằng: curl -fsSL https://get.docker.com | sh"
docker info > /dev/null 2>&1 || die "Docker chưa chạy, hoặc tài khoản này không có quyền dùng Docker."
version=$(docker compose version --short 2> /dev/null || true); version=${version#v}
[ -n "$version" ] && [ "$(printf '%s\n' 2.30.0 "$version" | sort -V | head -n 1)" = 2.30.0 ] ||
  die "Cần Docker Compose từ 2.30 (đang có: ${version:-không có}). Hãy cập nhật gói docker-compose-plugin."

say "Kiểm tra .env"
[ -f .env ] || { echo "    Chưa có .env, tạo mới (chưa có khoá AI và thông báo đẩy, xem .env.example)."; : > .env; }
sed -i 's/\r$//' .env
[ -z "$(tail -c 1 .env)" ] || echo >> .env
chmod 600 .env
if ! has POSTGRES_PASSWORD; then
  docker volume inspect quan-ly-nghi-phep-db > /dev/null 2>&1 &&
    die "Database đã có sẵn nhưng .env thiếu POSTGRES_PASSWORD. Hãy khôi phục .env cũ."
  put POSTGRES_PASSWORD "$(random)"
fi
has CRON_SECRET || put CRON_SECRET "$(random)"
# App tự nhắc các đơn chờ quá 24 giờ, mỗi ngày từ 8 giờ sáng. Muốn tắt hoặc đổi giờ: trang Quản trị → Nhắc đơn chờ.
has REMINDER_HOUR || put REMINDER_HOUR 8
# Máy chủ luôn đứng sau đúng một proxy HTTPS và không mở thẳng cổng app ra Internet.
has TRUSTED_PROXY_HOPS || put TRUSTED_PROXY_HOPS 1
has APP_BIND || put APP_BIND 127.0.0.1
# Chỉ chọn cổng ở lần đầu: từ lần sau cổng "bận" là do chính app này.
has APP_PORT || put APP_PORT "$(free_port 3000)"
has DB_PORT || put DB_PORT "$(free_port 5435)"

say "Build image"
docker volume create quan-ly-nghi-phep-db > /dev/null
docker compose build

say "Bật database"
docker compose up -d --wait db

if [ -n "$dump" ]; then
  say "Nạp dữ liệu từ $dump"
  state=$(docker compose exec -T db psql -U postgres -d quan-ly-nghi-phep -Atc \
    "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
  [ "$state" = 0 ] || die "Database đã có dữ liệu nên không nạp đè. Khôi phục có chủ đích: xem README, mục Docker."
  docker compose exec -T db pg_restore -U postgres -d quan-ly-nghi-phep --no-owner --single-transaction --exit-on-error < "$dump"
fi

say "Sao lưu database"
mkdir -p backups
docker compose run --rm -T backup

say "Chạy migration"
docker compose run --rm -T migrate

say "Thay app"
docker compose up -d --wait --wait-timeout 120 app || { docker compose logs --tail 40 app; die "App không khởi động được, xem log ở trên."; }
# Dịch vụ tuỳ chọn trong COMPOSE_PROFILES (Cloudflare Tunnel).
docker compose up -d

docker compose ps
say "Xong. App đang chạy tại http://$(get APP_BIND):$(get APP_PORT)"
echo "    Đăng nhập phải qua tên miền HTTPS (cookie chỉ gửi qua HTTPS)."
