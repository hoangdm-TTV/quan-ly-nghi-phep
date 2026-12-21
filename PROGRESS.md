# PROGRESS
## Đang làm
- CC-01/CC-02 Clean code theo đợt (skill `clean-code-architecture`). Đợt 1–3 xong, chờ Đợt 4 (hội thoại mới).
- AI-02 + AI-03A/C (trợ lý có danh sách ra ngoài/đi muộn/về sớm, top tháng, markdown đậm/gạch đầu dòng; gợi ý theo vai trò `lib/assistant/suggestions.ts`; lịch sử chat sessionStorage theo userId + nút Cuộc trò chuyện mới): code xong, tsc OK; chờ test widget với Admin/Trưởng nhóm/Nhân viên (F5 giữ lịch sử, header 375px) + ui-check.
- BC-01 trang `/reports` (nghỉ phép; ra ngoài/đi muộn/về sớm theo ngày-tuần-tháng, team, người): code xong, chờ ui-check 375/768/1440 + thử tài khoản Trưởng nhóm.
- RV-01 sửa 14 lỗi code review (bottom nav, popup tạo đơn, lịch vắng mặt `compact`, chat AI cắt tin >2000 + xoá lịch sử khi đăng xuất, chân sidebar hiện tên, badge chờ, ô tăng ca 375px chiếm cả hàng không gãy dòng): code xong, tsc OK; ui-check 375/768/1440 OK (tài khoản Giám đốc, 6 trang, không tràn); còn: xem lịch `compact` bằng tài khoản STAFF, thử tay popup tạo đơn/menu trái/dropdown thông báo trên điện thoại; chưa commit.
- RV-02 việc treo nhỏ (holiday-form bấm nền đóng, khoá Esc/X/Hủy khi đang lưu; bỏ export `buildUserDataScope`; HUONG-DAN A4 + FAQ chữ ký mẫu; "Quy trình duyệt" xếp ngang từ xl; trang hồ sơ sửa tiêu đề + câu chữ ký; icon BellPlus): xong, tsc OK, ui-check chi tiết đơn/hồ sơ OK; chờ thử tay form ngày lễ bằng tài khoản có quyền ngày lễ; chưa commit (không commit `tsconfig.tsbuildinfo`).
- RV-03 sửa 8 lỗi review lần 2 (menu trái đóng khi đổi trang; thẻ "Đã duyệt" luôn là ngày đã duyệt; bỏ chữ manager_id; thanh dưới z-40 khi mở popup; form ngày lễ nhập dở bấm nền không đóng; xoá chat AI khi vào /login; cắt tin không gãy emoji; FAQ "chỉ có vai trò Kế toán"): xong, tsc OK; chờ thử tay trên điện thoại; chưa commit.
- AI-04/05 Giám sát + Cài đặt AI trên web (`/admin/ai-monitor`): log câu hỏi/lỗi/model/tốc độ/token, 👍/👎, form đổi model/thứ tự/hạn mức/reasoning/timeout + nút Thử (bảng `ai_settings`, migration 016): xong, tsc OK, ui-check OK, test API OK; chưa commit.
- AI-08 Tăng tốc lần 2 (code xong, tsc OK, chưa commit): **stream** (`gemini-client` đọc SSE, `model-race` lấy model ra chữ đầu tiên trước, route trả NDJSON, widget hiện chữ dần) → chữ đầu ~1,1s; **FAQ trả thẳng** khi câu hỏi đầu trùng ≥80% câu H: của FAQ đúng role (bỏ qua câu hỏi số liệu cá nhân/FAQ nhắc "trợ lý"), log model `faq`; **lưu câu trả lời** `lib/assistant/answer-cache.ts` (khoá = tài liệu + dữ liệu + giờ VN, 1 giờ, 500 mục), log model `cache`. Chờ: thử widget trên web (stream hiện dần, 👍/👎 vẫn có, lỗi giữa chừng giữ phần đã hiện) rồi commit. (Chạy đua model + lưu câu trả lời đã bỏ ở AI-09.)
- AI-09 Trợ lý gọi hàm (function calling, code xong, tsc OK, chưa commit): AI có 1 công cụ `tra_cuu(nguon enum, tu_ngay, den_ngay, trang_thai, loai, nam, tu_khoa, nhan_vien, tong_hop)`; danh mục nguồn `lib/assistant/catalog.ts` (don_nghi_phep, don_ra_ngoai, so_du_phep, cho_toi_duyet, nhan_vien, ngay_le, tai_lieu) đều lọc bằng `buildReportDataScope`/hàng đợi duyệt sẵn có; máy chủ lọc/nhóm/cộng/xếp, cắt 50.000 ký tự + `_cat_bot`; đổi tên → id trong phạm vi (nhiều người khớp → `_loi`); vòng gọi Gemini REST gốc `lib/assistant/gemini-agent.ts` (tối đa 6 vòng, vòng cuối mode NONE, đổi model khi lỗi, NDJSON tool/delta/reset/done); prompt 3 phần + mốc ngày tính sẵn; cài đặt thêm: bật/tắt, số vòng, câu/ngày theo vai trò, tắt nguồn, lời dặn thêm; nhật ký lưu từng lần tra (migration 017); 10 câu/phút/người. Đã test: mọi nguồn × 7 vai trò trên DB local, 8 câu thật với Gemini (Admin/Nhân viên/Trưởng nhóm) đúng. Migration 017 đã chạy trên local (21/12). Chờ: thử widget trên web bằng tài khoản thật, commit.


## Việc tiếp theo
- NV-01: commit (ô tìm nhân viên + lọc tên trang duyệt + bấm tên ra đơn); ui-check khi có phiên đăng nhập.
- OT-02: chạy `migrations/013_overtime_cap.sql` trên production (nếu chưa), kiểm tra danh sách 180'; ui-check 375/768/1440: trang chi tiết đơn ra ngoài, `/dashboard/details?type=out-office&actual=1&overtime=1`, form nhân sự; commit.
- HOL-01: test thêm/sửa/thêm trùng ngày lễ trên production (sau deploy).
- Restart production server (`bodySizeLimit: 6mb`, `.env` AI mới); test widget AI với 7 role.
- Thử trên môi trường test: đăng nhập tài khoản bị khoá (S1), route `/api/notifications/reminders` (S3).
- NT-01: test thông báo Trưởng nhóm (STAFF + TEAM_LEAD cùng team), xem chuông TEAM_LEAD.
- Đợt 4+: tách `lib/` (lõi duyệt/từ chối/huỷ, `leave/actions.ts`, `dashboard/queries.ts`, `push.ts`); gom validation vào `lib/validation/`.
- BC-02: xuất Excel trang `/reports` (thư viện `xlsx` có sẵn).
- AI-09: chạy `migrations/017_ai_tool_calls.sql` trên production (local đã chạy; chưa chạy thì nhật ký vẫn ghi theo cột cũ, không có "Dữ liệu đã tra"); thử widget: "Đang tra…", "Đã tra: …", câu hỏi kỳ bất kỳ/tên người; xem /admin/ai-monitor phần Dữ liệu đã tra.
- AI-04/05 production: chạy `migrations/016_ai_chat_logs.sql`, restart; vào /admin/ai-monitor > Cài đặt AI chỉnh model/hạn mức (không cần sửa .env); sau 1 tuần xem tỷ lệ 👎.

## Quyết định đã chốt
- OT-01: hết giờ hành chính 18:00. Về muộn chỉ đếm khi về sau `end_time` và ≤18:00; về sau 18:00 chỉ ghi trong đơn. Tăng ca (chỉ đơn OUTING) = max(18:00, giờ ra) → giờ về, tối đa `users.overtime_cap_minutes` (60; 180 bảo vệ/lái xe/tạp vụ, HR sửa trong form nhân sự).
- OT-01 giờ về: ảnh Timemark → giờ chụp EXIF hợp lệ, không thì giờ tải (đơn tự hoàn tất); Kế toán xác nhận (cả sau 18:00) → giờ nhập, lệch giờ bấm >5' bắt buộc lý do (lưu approval_history). Ảnh thiếu EXIF/lệch >30' → chỉ cảnh báo, không sửa giờ.
- Công thức giờ về/trễ/tăng ca gom ở `lib/out-office/time-deviation.ts` (cần JOIN users AS `u`).
- OO-TIME: Kế toán chốt thời gian thực tế = giờ về − giờ Bảo vệ xác nhận ra; lệch ra/về so với đăng ký chỉ để nhắc nhở.
- Làm theo đợt, mỗi đợt một hội thoại; mỗi đợt chạy `npx tsc --noEmit` + `scripts/ui-check.mjs` (375/768/1440).
- AI: chuỗi `AI_MODEL` + `AI_FALLBACK_MODELS`, mỗi model 20s, cả chuỗi 55s; knowledge base = `docs/HUONG-DAN-SU-DUNG.md` + `docs/faq/<role>.md`, chỉ lấy FAQ đúng role. Trả lời markdown tối giản (đậm, gạch đầu dòng); danh sách gửi AI ≤30 dòng, lý do ≤80 ký tự.
- AI-09 (thay AI-02 scope-stats nạp sẵn): AI chỉ đọc qua `tra_cuu`, mỗi nguồn tự áp `buildReportDataScope` → không thấy hơn người hỏi; nguồn `nhan_vien`/`cho_toi_duyet` chỉ hiện cho người có phạm vi rộng/quyền duyệt. Đếm/cộng bắt buộc qua `tong_hop` phía máy chủ. temperature 0.2; "none" = không gửi thinkingConfig. Thêm nguồn mới: 1 phần tử trong `SOURCES` (catalog.ts).
- NT-01: TEAM_LEAD cùng `team_id` nhận thông báo tạo/sửa/huỷ đơn (`notifyTeamLeadsOf*`, type `LEAVE_TEAM`/`OUT_OFFICE_TEAM`); bỏ qua nếu TEAM_LEAD là `manager_id`.
- Font: giữ `next/font/google` (Be Vietnam Pro 400–700 + 900); máy build cần vào được fonts.googleapis.com.
- AI-04/05: cài đặt AI lưu DB (`ai_settings`, cache 15s, ưu tiên hơn .env; API key chỉ ở .env; model mới phải Thử OK mới lưu). Model chính `gemini-3.5-flash-lite` (đo 18/12: 1,1–1,6s/câu; flash 10–21s, hay timeout 20s rồi 429), `reasoning_effort=minimal` (`AI_REASONING_EFFORT`); model lỗi 429/5xx tạm đẩy xuống cuối chuỗi 30–60s. Nhật ký giữ 90 ngày, hạn mức tự đếm (RPD reset 0h Pacific).

## Vấn đề còn treo
- PW-EYE + DB-01 (tổng quan Bảo vệ/Kế toán) chưa kiểm tra giao diện ở 375/768/1440.
- Có thể xoá hẳn chức năng upload giấy sau khi xác nhận không còn đơn `WAITING_FOR_DOC`.
- Migrations có 2 file `006_*`, thiếu `008` (chỉ ghi chú, không đổi tên file cũ).
- Đợt 2–3 chưa chạy `ui-check` (thiếu `UI_SESSION_ID`).
- Dự án chưa có cấu hình ESLint → chưa lint được.
