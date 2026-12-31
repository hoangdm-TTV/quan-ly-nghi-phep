#!/bin/bash
# Chạy trong dịch vụ "backup" của docker-compose.yml.
#
#   now           Sao lưu ngay ra backups/ rồi đẩy ra ngoài máy chủ. deploy.sh, npm run docker gọi trước khi migrate.
#   daily         Chạy mãi: mỗi ngày từ 3 giờ sáng (giờ Việt Nam) sao lưu một bản và đẩy ra ngoài.
#   restore-test  Khôi phục thử bản mới nhất ở ngoài (chưa cài thì bản trong backups/) vào một PostgreSQL tạm nằm
#                 trong container này, đếm dữ liệu rồi bỏ. Không đụng tới database thật.
#   healthy       Lần sao lưu trọn vẹn gần nhất có trong vòng 26 giờ không (healthcheck gọi).
#
# OFFSITE_REMOTE: nơi lưu ngoài máy chủ, theo cú pháp rclone (ví dụ "offsite:"). Trống = chỉ lưu trên máy này.
set -euo pipefail
umask 077
KEEP=${BACKUP_KEEP:-30}
OFFSITE_REMOTE=${OFFSITE_REMOTE:-}
OFFSITE_KEEP_DAYS=${OFFSITE_KEEP_DAYS:-30}
MARKER=/backups/.last-ok
HOUR=3
RETRY_SECONDS=1800

log() { echo "$(date '+%F %T') $*"; }
local_dumps() { find /backups -maxdepth 1 -name 'auto-????????-??????.dump' | sort -r; }
newest_dump() { local_dumps | sed -n 1p; }

dump() {
  local file
  file="/backups/auto-$(date +%Y%m%d-%H%M%S).dump"
  # Ghi ra tệp tạm rồi mới đổi tên: bản sao lưu dở dang không bao giờ mang tên hợp lệ.
  if ! { pg_dump -Fc -f "$file.partial" && pg_restore --list "$file.partial" > /dev/null; }; then
    rm -f "$file.partial"
    log "LỖI: không sao lưu được database."
    return 1
  fi
  mv "$file.partial" "$file" || return 1
  log "Đã sao lưu: backups/${file##*/}"
  local_dumps | tail -n +$((KEEP + 1)) | xargs -r rm -f --
}

# Đẩy bản mới nhất ra ngoài. Chỉ xóa bản cũ ở ngoài sau khi bản mới đã lên đủ.
upload() {
  if [ -z "$OFFSITE_REMOTE" ]; then
    log "CẢNH BÁO: chưa đặt OFFSITE_REMOTE nên bản sao lưu chỉ nằm trên máy này."
    return 0
  fi
  local file
  file=$(newest_dump)
  if ! rclone copy "$file" "$OFFSITE_REMOTE" --retries 3 ||
    ! rclone lsf "$OFFSITE_REMOTE" --files-only | grep -qxF "${file##*/}"; then
    log "LỖI: không đẩy được ${file##*/} ra ngoài máy chủ."
    return 1
  fi
  log "Đã đẩy ra ngoài: ${file##*/}"
  rclone delete "$OFFSITE_REMOTE" --include 'auto-*.dump' --min-age "${OFFSITE_KEEP_DAYS}d" ||
    log "CẢNH BÁO: chưa xóa được bản cũ ở ngoài."
}

daily() {
  trap 'exit 0' TERM INT
  log "Sao lưu tự động mỗi ngày từ $HOUR giờ."
  while true; do
    local today wait=300
    today=$(date +%Y%m%d)
    if [ "$(date +%-H)" -ge "$HOUR" ] && [ "$(date -r "$MARKER" +%Y%m%d 2> /dev/null || true)" != "$today" ]; then
      # Hôm nay đã có bản rồi mà chưa đẩy được thì chỉ đẩy lại, không tạo thêm bản mới đẩy bản cũ đi.
      if { [[ "$(newest_dump)" == */auto-"$today"-* ]] || dump; } && upload; then touch "$MARKER"; else wait=$RETRY_SECONDS; fi
    fi
    sleep "$wait" & wait $!
  done
}

restore_test() {
  local work=/tmp/restore-test name file
  mkdir -p "$work"
  if [ -n "$OFFSITE_REMOTE" ]; then
    name=$(rclone lsf "$OFFSITE_REMOTE" --files-only --include 'auto-*.dump' | sort | tail -n 1)
    [ -n "$name" ] || { log "LỖI: bên ngoài chưa có bản sao lưu nào."; return 1; }
    log "Tải $name từ bên ngoài về"
    rclone copy "${OFFSITE_REMOTE%/}$([[ $OFFSITE_REMOTE == *: ]] || echo /)$name" "$work"
    file="$work/$name"
  else
    file=$(newest_dump)
    [ -n "$file" ] || { log "LỖI: backups/ chưa có bản sao lưu nào."; return 1; }
    log "Chưa đặt OFFSITE_REMOTE, thử bản trên máy này: ${file##*/}"
    cp "$file" "$work/"
    file="$work/${file##*/}"
  fi
  chown -R postgres "$work"

  # PostgreSQL tạm chỉ nghe qua socket trong container; bỏ mọi biến PG* để không thể nối nhầm sang database thật.
  unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE
  gosu postgres initdb -D "$work/data" -U postgres --auth=trust > /dev/null
  gosu postgres pg_ctl -D "$work/data" -o "-c listen_addresses='' -k $work" -l "$work/log" -w start > /dev/null
  export PGHOST="$work" PGUSER=postgres
  createdb restored
  pg_restore -d restored --no-owner --single-transaction --exit-on-error "$file"
  log "Khôi phục được. Số liệu trong bản sao lưu:"
  psql -d restored -v ON_ERROR_STOP=1 -P footer=off -c "
    SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public') AS \"Số bảng\",
           (SELECT count(*) FROM users) AS \"Tài khoản\",
           (SELECT count(*) FROM leave_requests) AS \"Đơn nghỉ\",
           (SELECT count(*) FROM out_office_requests) AS \"Đơn ra ngoài\",
           (SELECT to_char(max(created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI') FROM audit_logs) AS \"Nhật ký mới nhất\",
           (SELECT max(version) FROM schema_migrations) AS \"Migration cuối\""
  [ "$(psql -d restored -Atc 'SELECT count(*) > 0 FROM users')" = t ] || { log "LỖI: bản sao lưu không có tài khoản nào."; return 1; }
  gosu postgres pg_ctl -D "$work/data" -m fast stop > /dev/null
  log "THỬ KHÔI PHỤC ĐẠT."
}

case "${1:-now}" in
  # Đẩy ra ngoài lỗi thì không chặn deploy: đã có bản trên máy, dịch vụ daily sẽ đẩy lại.
  now) dump; if upload; then touch "$MARKER"; fi ;;
  daily) daily ;;
  restore-test) restore_test ;;
  healthy) [ -n "$(find "$MARKER" -mmin -1560 2> /dev/null)" ] ;;
  *) echo "Dùng: now | daily | restore-test | healthy" >&2; exit 2 ;;
esac
