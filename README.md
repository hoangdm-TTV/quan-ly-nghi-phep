# Quản lý nghỉ phép & đơn ra ngoài

Ứng dụng web nội bộ của Tri Thức Việt để quản lý hồ sơ nhân sự, đơn nghỉ phép, đơn ra ngoài, phê duyệt, ngày lễ và báo cáo theo phạm vi dữ liệu của người dùng.

## Chức năng hiện có

- Đăng nhập bằng `login_username` tùy chọn (có thể là chữ, số hoặc giá trị khác) hoặc email đầy đủ cùng mật khẩu; email đầy đủ vẫn được giữ trong database cho liên hệ/thông báo. Mật khẩu được lưu dưới dạng bcrypt hash. Session được lưu trong PostgreSQL, thời hạn 7 ngày, cookie `HttpOnly` và `SameSite=Lax`.
- Tạo, xem và theo dõi đơn nghỉ phép; chọn buổi bắt đầu/kết thúc để xin nửa ngày hoặc nhiều ngày lẻ như 1,5 ngày trong cùng một đơn, cùng người thay thế và ghi chú bàn giao. Số ngày phép loại trừ Chủ Nhật và ngày lễ đang hoạt động; thứ Hai đến thứ Bảy được tính là ngày làm việc.
- Quản lý hạn mức nghỉ theo nhân viên/năm; đơn đang chờ được tính vào ngày đã giữ chỗ. Nhân viên có thể sửa/hủy đơn khi còn ở trạng thái cho phép; chỉnh sửa được ghi lịch sử, còn hủy thì xóa hẳn đơn cùng lịch sử, lịch nhắc và thông báo trong app của đơn đó.
- Đơn nghỉ phép và đơn ra ngoài mới yêu cầu chữ ký điện tử của người làm đơn. Đơn nghỉ phép có chữ ký tự hoàn tất sau cấp duyệt cuối; đơn cũ chưa có chữ ký vẫn có thể nộp ảnh/PDF giấy. Tệp lưu trong PostgreSQL và tải qua route có xác thực/phân quyền.
- Tạo đơn ra ngoài theo ngày, giờ, mục đích và lý do. Hệ thống kiểm tra giờ hợp lệ, tính thời lượng dự kiến và phát hiện khoảng giờ bị trùng; đơn có chữ ký vẫn phải được duyệt trước khi đi và Kế toán xác nhận sau khi về.
- Team Lead duyệt đơn ra ngoài/về sớm trong team được gán hoặc khi được gán trực tiếp; Manager/Director được gán trong `manager_id` duyệt theo workflow. Admin có thể duyệt đè. Sau khi nhân viên quay lại, Kế toán xác nhận; thời điểm xác nhận được lưu để đối soát. Nhân viên không phải nộp giấy.
- Đơn ra ngoài cũ đã hoàn tất và tệp đã nộp vẫn được giữ, xem và tải như trước. Lịch sử ghi nhận tạo, chỉnh sửa, duyệt/từ chối và xác nhận đã về.
- Nghỉ phép: Director cũng tạo được đơn cá nhân. Đơn trên 1 ngày hoặc làm tổng nghỉ trong tháng vượt 1 ngày cần Director duyệt; Manager có thể duyệt cấp 1 hoặc Director duyệt trực tiếp khi còn `PENDING`. Riêng đơn nghỉ của chính Director do `manager_id` duyệt một lần để tránh tự duyệt. Đơn ra ngoài của Director cũng chuyển tới `manager_id` theo luồng một cấp hiện tại.
- Danh bạ nhân sự theo phạm vi tài khoản; hỗ trợ tìm kiếm, lọc phòng ban/team, trạng thái nhân sự, người chưa được phân bổ và nhân viên chưa có hạn mức phép.
- Dashboard theo vai trò, các chỉ số có thể mở danh sách chi tiết; báo cáo được giới hạn theo scope người đăng nhập.
- Theo dõi đơn ra ngoài đã hoàn tất: so sánh giờ kết thúc đăng ký với thời điểm Kế toán xác nhận (hoặc giờ nộp giấy của hồ sơ cũ), phân loại đúng/trước giờ hoặc muộn. Đây là thời điểm ghi nhận, không phải dữ liệu check-in/GPS.
- Thông báo nội bộ; Web Push là tùy chọn. App tự nhắc hàng đợi duyệt và hàng đợi Kế toán quá 24 giờ mỗi ngày theo `REMINDER_HOUR`.
- Quản lý nhân sự tại `/admin/hr` và ngày lễ tại `/holidays` theo quyền được kiểm tra phía server.

> **Giới hạn dữ liệu theo dõi:** với luồng hiện tại, thời điểm đối soát là lúc Kế toán bấm xác nhận; hồ sơ cũ dùng thời điểm nộp giấy. Hệ thống không ghi nhận check-in/GPS hoặc giờ rời công ty tự động.

## Ma trận phân quyền

Bảng dưới mô tả **quyền đang được code thực thi**, tách phạm vi xem khỏi người có thể xử lý đơn. Một nhân viên có thể được cấp nhiều vai trò; quyền được cộng dồn, còn vai trò chính vẫn dùng để hiển thị và phân loại nghiệp vụ.

| Vai trò | Xem đơn / báo cáo | Danh bạ nhân sự | Tạo đơn cá nhân | Duyệt nghỉ phép | Duyệt đơn ra ngoài | Xác nhận đã về |
| --- | --- | --- | --- | --- | --- | --- |
| `STAFF` | Đơn cá nhân | Cá nhân | Có | Không | Không | Không |
| `TEAM_LEAD` | Đơn cá nhân và đơn trong team nếu được gán team | Team | Có | Không | Đơn trong team hoặc được gán trực tiếp | Không |
| `MANAGER` | Đơn cá nhân và đơn trong phòng ban | Phòng ban | Có | Theo cấp duyệt và `manager_id` | Nếu được gán làm `manager_id` | Chỉ xác nhận thay khi là người duyệt đơn của Kế toán duy nhất đang hoạt động |
| `ACCOUNTANT` | Toàn công ty | Toàn công ty | Có | Không | Không | Đơn toàn công ty, trừ đơn của chính mình |
| `DIRECTOR` | Toàn công ty và đơn cá nhân | Toàn công ty | Có | Theo cấp duyệt và `manager_id` | Nếu được gán làm `manager_id` | Chỉ xác nhận thay khi là người duyệt đơn của Kế toán duy nhất đang hoạt động |
| `ADMIN` | Toàn công ty | Toàn công ty | Có | Mọi đơn đang chờ, trừ đơn của mình | Mọi đơn đang chờ, trừ đơn của mình | Mọi đơn đã duyệt, trừ đơn của mình |

Scope đọc danh sách được tạo phía server trong `lib/auth/data-scope.ts`: `MANAGER` thấy phòng ban, `TEAM_LEAD` thấy team khi đã được gán `team_id`, còn `DIRECTOR`, `ACCOUNTANT` và `ADMIN` thấy toàn công ty. `TEAM_LEAD` duyệt đơn ra ngoài/về sớm của người cùng team hoặc người được gán trực tiếp; `MANAGER`/`DIRECTOR` duyệt theo workflow hiện có; `ADMIN` có thể duyệt hoặc từ chối trực tiếp mọi đơn đang chờ, bỏ qua cấp duyệt và liên kết `manager_id`. Kế toán và Admin có thể xác nhận đơn ra ngoài đã duyệt của người khác. Thao tác được ghi lịch sử riêng; quyền tự duyệt/tự xác nhận đơn của chính mình vẫn bị chặn. Queue nghỉ phép của Manager vẫn dùng `manager_id`, không kiểm tra thêm `applicant.department_id === manager.department_id`.

> **Cách hiểu quyền xử lý đơn ra ngoài:** Manager/Director được gán trong `manager_id` duyệt theo quy trình; Admin có thể duyệt trực tiếp. Sau khi nhân viên quay lại, Kế toán hoặc Admin xác nhận; người dùng không thể tự xác nhận đơn của mình. Đơn cá nhân của mọi vai trò, gồm Admin, cần `manager_id` hợp lệ để gửi.

### Luồng nghỉ phép đang chạy

- Khi gửi đơn mới, người làm đơn phải ký điện tử. Chữ ký và người ký được lưu riêng trên từng đơn; người duyệt được ghi nhận trong lịch sử nhưng không cần ảnh chữ ký.
- Đơn tối đa 1 ngày chỉ cần Manager được gán trong `manager_id` duyệt một cấp nếu tổng nghỉ trong tháng sau khi cộng đơn này không vượt 1 ngày.
- Đơn trên 1 ngày hoặc làm tổng ngày nghỉ trong tháng vượt 1 ngày, với người xin không phải Director: Manager có thể duyệt cấp 1, chuyển sang `APPROVED_BY_LEAD` để Director duyệt cấp 2; Director cũng có thể duyệt trực tiếp khi đơn còn `PENDING`, bỏ qua Manager.
- Tổng tháng tính các ngày làm việc nghỉ phép trong cùng tháng, gồm đơn đang chờ và đã duyệt; đơn bị từ chối/hủy không tính. Mỗi đơn lưu kết quả yêu cầu cấp Director tại thời điểm gửi/sửa; các đơn đã gửi trước đó không tự đổi luồng, chỉ đơn đang chờ được tính lại khi sửa.
- Đơn của chính Director do người được gán trong `manager_id` duyệt một lần; Director không tự duyệt.
- Khi Director duyệt trực tiếp đơn cần chuyển cấp của người khác, đơn rời `PENDING` và không còn nằm trong queue Manager. Tất cả người dùng, gồm Director, vẫn cần `manager_id` hợp lệ khi tạo đơn.
- Người có thẩm quyền ở cấp hiện tại có thể từ chối; từ chối chuyển đơn sang `REJECTED`. Sau cấp duyệt cuối, đơn có chữ ký người làm đơn chuyển thẳng sang `COMPLETED`. Đơn cũ chưa có chữ ký chuyển sang `WAITING_FOR_DOC`; chủ đơn nộp giấy để hoàn tất.
- Admin có thể duyệt trực tiếp hoặc từ chối đơn `PENDING`/`APPROVED_BY_LEAD` của người khác, không cần theo cấp duyệt thông thường. Đơn nghỉ phép của chính Admin vẫn phải do người khác duyệt.

```mermaid
flowchart TD
    A[Người dùng gửi đơn] --> B[PENDING]
    B --> A2{Người xin là Director?}
    A2 -- Có --> A3[manager_id duyệt một lần]
    A3 -- Từ chối --> R[REJECTED]
    A3 -- Duyệt --> Z{Có chữ ký người làm đơn?}
    A2 -- Không --> C{Đơn >1 ngày hoặc tổng nghỉ tháng >1?}
    C -- Không --> E{Ai được gán xử lý?}
    E -- MANAGER --> P{MANAGER quyết định}
    P -- Từ chối --> R[REJECTED]
    P -- Duyệt --> Z
    E -- DIRECTOR theo nhánh dự phòng --> J[DIRECTOR duyệt trực tiếp]
    J -- Từ chối --> R
    J -- Duyệt --> Z
    C -- Có --> Q{Ai duyệt khi đơn còn PENDING?}
    Q -- MANAGER duyệt trước --> F{MANAGER duyệt cấp 1}
    F -- Từ chối --> R
    F -- Duyệt --> G[APPROVED_BY_LEAD]
    G --> H[Hàng đợi DIRECTOR]
    H --> I{DIRECTOR duyệt cấp 2}
    I -- Từ chối --> R
    I -- Duyệt --> Z
    Q -- DIRECTOR duyệt trước --> K[DIRECTOR duyệt trực tiếp; bỏ qua MANAGER]
    K -- Từ chối --> R
    K -- Duyệt --> Z
    Z -- Có --> L[COMPLETED]
    Z -- Không, đơn cũ --> N[WAITING_FOR_DOC; chủ đơn nộp giấy]
    N --> L
    B --> M[Chủ đơn hủy khi trạng thái cho phép]
    M --> O[Đơn bị xóa hẳn]
```

Yêu cầu chuyển cấp được lưu trong `requires_director_approval`: đơn trên 1 ngày luôn cần Director; đơn ngắn hơn cũng cần Director nếu cộng số ngày nghỉ theo từng tháng (tính cả đơn đang chờ/đã duyệt) làm tổng vượt 1 ngày. Đơn qua nhiều tháng được phân bổ số ngày làm việc vào từng tháng. Queue Manager lấy đơn `PENDING` có `users.manager_id` trùng tài khoản đó. Queue Director gồm đơn có cờ yêu cầu Director và đơn `PENDING` có `manager_id` trùng Director, thỏa nhánh được gán/dự phòng. **Điểm cần biết:** evaluator cho Director duyệt trực tiếp đơn tối đa 1 ngày khi phòng ban không có Manager đang hoạt động, nhưng query queue nhánh này vẫn yêu cầu `manager_id` trỏ tới Director; nếu không, đơn có thể không hiện trong queue. Đơn Director chỉ do người được gán trong `manager_id` xử lý. Lịch sử ghi `APPROVED_LEAD` hoặc `APPROVED_DIRECTOR` theo người duyệt.

### Luồng đơn ra ngoài hiện hành

```mermaid
flowchart TD
    A[Người làm đơn ký và gửi] --> B[PENDING]
    B --> C{Manager/Director được gán trong manager_id?}
    C -- Không --> X[Không có quyền duyệt]
    C -- Từ chối --> R[REJECTED]
    C -- Duyệt --> D[APPROVED; chờ Kế toán]
    D --> E{Người xin là Kế toán duy nhất đang hoạt động?}
    E -- Có --> F[Người duyệt đơn xác nhận thay]
    E -- Không --> G[Kế toán khác xác nhận]
    F --> H[COMPLETED]
    G --> H
```

Luồng thông thường được duyệt trước khi đi một cấp. Team Lead có thể duyệt đơn của cùng team hoặc người được gán trực tiếp; Manager/Director được xác định theo `manager_id`. Admin có thể duyệt hoặc từ chối mọi đơn `PENDING` của người khác. Queue xác nhận hiển thị đơn `APPROVED` của người khác cho Kế toán và Admin. Nếu người xin là Kế toán duy nhất đang hoạt động, người duyệt đơn xác nhận thay. Khi xác nhận, hệ thống chuyển đơn sang `COMPLETED`, lưu thời điểm bấm xác nhận và ghi chú tùy chọn. Đơn cũ đã nộp giấy cùng tệp vẫn được giữ nguyên; nhân viên không tải giấy trong luồng mới.

## Cài đặt và chạy ứng dụng

### Yêu cầu

- Node.js 24 (cùng phiên bản với `Dockerfile` và CI).
- PostgreSQL.
- `psql`/`pg_dump` để sao lưu và kiểm tra database (khởi tạo dùng `npm run migrate`, không cần `psql`).

### Cấu hình

```bash
npm install
```

Sao chép `.env.example` thành `.env.local`, sau đó sửa thông tin kết nối. Không commit `.env`, `.env.local` hoặc secrets vào Git.

```env
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/quan_ly_nghi_phep
CRON_SECRET=thay_bang_chuoi_ngau_nhien_dai_va_bao_mat
AI_API_KEY=gemini_api_key_lay_tu_google_ai_studio
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_MODEL=gemini-3.1-flash-lite
TRUSTED_PROXY_HOPS=0
```

`lib/db/pool.ts` cũng hỗ trợ cấu hình riêng `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` nếu không đặt `DATABASE_URL`. `PG_POOL_MAX` (mặc định 10) là số kết nối tối đa của mỗi tiến trình app. Mỗi câu lệnh bị huỷ sau 15 giây; transaction mở mà bỏ không 30 giây thì bị ngắt.

### Trợ lý AI hỏi đáp (MVP)

Trợ lý (tên hiển thị ở `lib/assistant/name.ts`) mở bằng nút nổi kéo được trong khu vực dashboard sau khi đăng nhập. Mặc định dùng Google Gemini API với endpoint tương thích OpenAI Chat Completions. Lấy API key trong Google AI Studio rồi đặt `AI_API_KEY` trong `.env.local`; giữ key phía server và không commit/chia sẻ key. Có thể tùy chỉnh `AI_BASE_URL` và `AI_MODEL`. Nếu thiếu khóa, trợ lý trả thông báo cấu hình thay vì gọi mô hình. Mỗi câu hỏi, server lấy sẵn những thứ có thể cần rồi mới gọi AI, nên đa số câu trả lời chỉ mất 1 vòng gọi: số liệu của chính người hỏi (`lib/assistant/my-snapshot.ts`), số liệu đã đếm/xếp hạng của kỳ được nhắc như "tuần trước", "ngày 24/12" (`period-digest.ts`), người duyệt thật (`approvers.ts`) và đoạn hướng dẫn liên quan (`knowledge-base.ts`). Thiếu thì AI tự tra qua một công cụ chỉ đọc (`tools.ts`, `catalog.ts`). Mọi số liệu đều theo đúng phạm vi người hỏi được xem. Viết tắt và câu nối tiếp xử lý ở `understand.ts`. **Tài liệu:** trợ lý chỉ đọc `docs/faq/` và các file `docs/HUONG-DAN*`; file khác trong `docs/` (vd. báo cáo kỹ thuật) không được dùng để trả lời. Trợ lý chỉ trả lời, không tạo/sửa/duyệt/hủy đơn.

### Database: khởi tạo và migration

Schema nằm trong nhiều file ở `migrations/`: `000_initial_database.sql` tạo schema gốc và dữ liệu ban đầu, các file `001` trở đi bổ sung dần. **Chỉ chạy `000` là chưa đủ.** `npm run migrate` ([`scripts/migrate.js`](scripts/migrate.js)) chạy những file chưa áp dụng, mỗi file trong một transaction, và ghi tên file vào bảng `schema_migrations(version, applied_at)`. File lỗi được rollback và quá trình dừng lại; sửa nguyên nhân rồi chạy lại lệnh. Ứng dụng **không tự thay đổi schema khi khởi động**.

Lệnh dùng `DATABASE_URL` (hoặc `PGHOST`, `PGPORT`...) theo thứ tự ưu tiên: biến môi trường của terminal, `.env.local`, `.env`. Dòng đầu tiên in ra là database đang kết nối; hãy kiểm tra đúng database.

#### Database mới (rỗng)

Tạo database từ một database quản trị có sẵn, nếu không sẽ gặp lỗi `database "quan_ly_nghi_phep" does not exist`:

```sql
CREATE DATABASE quan_ly_nghi_phep;
```

```bash
npm run migrate
```

#### Database đang chạy (production, chưa có bảng `schema_migrations`)

Làm **một lần** để runner biết những file nào đã được chạy tay. Khi chưa baseline, `npm run migrate` từ chối chạy.

1. Sao lưu: `pg_dump "$DATABASE_URL" -Fc -f backup.dump` (PowerShell: `$env:DATABASE_URL`).
2. Xác nhận database đã có đủ các migration tới `018`. Baseline chỉ đánh dấu, **không kiểm tra**: file bị đánh dấu nhầm sẽ không bao giờ được chạy. Câu sau kiểm tra các file gần nhất, mọi cột phải là `true`:

   ```sql
   SELECT to_regclass('public.leave_notice_exceptions') IS NOT NULL AS m010,
          to_regclass('public.team_leads') IS NOT NULL AS m015,
          to_regclass('public.ai_chat_logs') IS NOT NULL AS m016,
          EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_requests' AND column_name = 'approved_snapshot') AS m011,
          EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'out_office_requests' AND column_name = 'return_method') AS m012,
          EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'overtime_cap_minutes') AS m013,
          EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'roles') AS m014,
          EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ai_chat_logs' AND column_name = 'tool_calls') AS m017,
          EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'out_office_requests' AND column_name = 'return_photo_time_source') AS m018;
   ```

   File nào còn thiếu thì chạy tay bằng `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/<tên file>` trước khi baseline.
3. Đánh dấu tới `018`, rồi chạy phần còn lại (từ `019`):

   ```bash
   node scripts/migrate.js --baseline=018
   npm run migrate
   ```

`--baseline` không kèm số đánh dấu **mọi** file hiện có, kể cả `019`; chỉ dùng khi database thật sự đã có tất cả. Gọi thẳng `node scripts/migrate.js` khi có tham số, vì `npm run migrate --baseline` (thiếu `--`) không chuyển tham số tới script.

Những lần cập nhật sau chỉ cần `npm run migrate`.

#### Quy ước

- Thứ tự chạy là thứ tự tên file. Có hai file số `006`, chạy lần lượt: `006_admin_workflow_permissions.sql` (cần `004`), rồi `006_leave_contact_phone.sql` (độc lập). Không có file `008`.
- **Không đổi tên, không sửa file đã chạy**; tên file là khoá trong `schema_migrations`. Thay đổi mới thì thêm file có số lớn hơn file cuối trong `migrations/`.
- Mỗi file có tối đa một cặp `BEGIN;` / `COMMIT;`, mỗi lệnh nằm riêng một dòng. Runner bỏ cặp này và tự mở transaction.
- Không chạy lại bằng tay các file cũ: `010` và `014` sẽ báo lỗi đối tượng đã tồn tại, còn `003` **xoá vĩnh viễn** mọi đơn `CANCELLED`.
- `019` tạo index bằng `CREATE INDEX` thường, chặn ghi vào bảng trong lúc tạo. Nên chạy ngoài giờ làm việc; cách tạo trước bằng `CONCURRENTLY` ghi ở đầu file.
- `020` phải chạy **trước** khi khởi động bản code mới: trang tổng quan đọc bảng `data_versions`, thiếu bảng là lỗi.

#### Ghi chú từng migration

Migration `001` lấy phần trước `@` làm username ban đầu cho email `@trithucvietbn.com`; sau đó có thể đổi riêng từng tên (kể cả giá trị số như `123456`) bằng SQL `UPDATE users SET login_username = '123456' WHERE email = 'email-day-du@trithucvietbn.com';`. Migration `002` bổ sung dữ liệu giấy xác nhận khi về; `004` thêm chữ ký online và hỗ trợ xác nhận của Kế toán; `005` cho phép trạng thái chờ duyệt cấp 2 của đơn nghỉ phép; `006` cho phép ghi lịch sử phê duyệt và chữ ký xác nhận của Admin; `009` cho phép lưu đơn nghỉ chỉ có Chủ nhật với số ngày phép bằng 0; `010` thêm ngoại lệ báo trước đơn nghỉ phép do Giám đốc cấp một lần cho đúng nhân viên và ngày nghỉ; `014` thêm danh sách vai trò và điền role chính hiện tại vào danh sách cho nhân viên hiện có. Với migration `010`, quyền ngoại lệ hết hạn vào cuối ngày nghỉ được chọn, có lưu người cấp và lý do, và không thay đổi luồng duyệt đơn. Không xóa hoặc thay email liên hệ.

Nếu PostgreSQL báo `25P02 current transaction is aborted`, đó thường là lỗi phát sinh sau một câu lệnh trước đó đã thất bại trong transaction. Tìm lỗi đầu tiên trong log, xử lý nguyên nhân rồi chạy lại `npm run migrate`; không coi `25P02` là nguyên nhân gốc.

| File | Nội dung chính |
| --- | --- |
| `000_initial_database.sql` | Schema gốc (chưa gồm thay đổi từ `001` trở đi), dữ liệu nhân sự/phòng ban/team/ngày lễ, index, khóa ngoại, constraint, hạn mức, audit log, push và thông báo nội bộ. |
| `001_login_usernames.sql` | Migration bổ sung username đăng nhập riêng; không thay đổi email liên hệ. |
| `002_out_office_return_document.sql` | Thêm nơi lưu giấy xác nhận và thời điểm về cho hồ sơ ra ngoài cũ; điền thời điểm từ `updated_at` cho hồ sơ đã hoàn tất trước đó. |
| `003_delete_cancelled_requests.sql` | Xóa dữ liệu đơn đã hủy theo chính sách lưu trữ hiện hành. |
| `004_online_signatures.sql` | Thêm chữ ký online và action xác nhận nhân viên đã quay lại của Kế toán. |
| `005_leave_approval_status.sql` | Bổ sung `APPROVED_BY_LEAD` vào constraint trạng thái đơn nghỉ phép. |
| `006_admin_workflow_permissions.sql` | Chạy sau `004_online_signatures.sql`; mở rộng kiểu sự kiện lịch sử để ghi nhận Admin duyệt đơn và cho phép Admin được lưu trong chữ ký phê duyệt. |
| `006_leave_contact_phone.sql` | Thêm số điện thoại liên hệ trên đơn nghỉ phép. |
| `014_multiple_user_roles.sql` | Thêm danh sách vai trò, giữ nguyên role chính và gán role đó làm vai trò ban đầu cho nhân viên hiện có. |
| `019_schema_fixes_and_indexes.sql` | Bổ sung khoá ngoại `out_office_requests.departure_confirmed_by` (`ON DELETE SET NULL`) và 8 index cho danh sách, lịch sử, thông báo. |
| `020_request_data_version.sql` | Bảng `data_versions` và trigger tăng số phiên bản mỗi khi đơn được thêm, sửa, xoá; dùng làm khoá cache báo cáo trang tổng quan. |
| `026_usage_events.sql` | Bảng `usage_events`: số liệu ẩn danh về việc tạo đơn (không có người dùng, IP, nội dung, giờ), giữ 180 ngày. |
| `027_user_activity_days.sql` | Bảng `user_activity_days`: người dùng đã mở mục nào trong ngày nào (không có giờ, IP, loại máy), giữ 180 ngày; index `request_change_history(created_at)`. Dùng cho trang Đánh giá hành vi. |
| `028_behavior_settings_notes.sql` | Trang Đánh giá hành vi: `behavior_settings` (cài đặt trên web), `behavior_attendance_exemptions` (người không đối chiếu giờ chấm công), `behavior_notes` (ghi chú nhắc nhở), `behavior_monthly_summaries` (tháng đã gửi tóm tắt); index `out_office_requests(employee_id, request_date)`. |
| `031_photo_evidence.sql` | Lần chấm bị xóa chuyển sang `hourly_deleted_checks` để giữ ảnh; `photo_holds` (giữ ảnh khi khiếu nại), `photo_consents` (đã đồng ý cho dùng ảnh); chặn xóa nhân viên còn dữ liệu chấm công theo giờ. |
| `032_reminder_settings.sql` | Bảng `reminder_settings`: Admin bật/tắt và chọn giờ tự nhắc đơn. |

### Chạy ở chế độ phát triển và production

```bash
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000). Cấu hình `next.config.mjs` dùng `.next-dev` khi chạy development và `.next` khi build production để tách cache.

Build và chạy production:

```bash
npm run build
npm run start
```

Các lệnh được khai báo trong `package.json`: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`, `npm run migrate`, `npm run seed`; các lệnh kiểm tra (`typecheck`, `lint`, `test`, `test:integration`, `test:e2e`) ở mục [Kiểm tra chất lượng](#kiểm-tra-chất-lượng-type-check-lint-test).

### Chạy bằng Docker

App và PostgreSQL 18 đều chạy trong Docker. Cần Docker Desktop (hoặc Docker Engine với Compose từ 2.30), Node.js, và file `.env` ở thư mục gốc có `POSTGRES_PASSWORD` (chỉ chữ và số). Lần đầu và **mỗi lần sửa code, thêm migration hoặc đổi `.env`** đều dùng một lệnh:

```bash
npm run docker
```

Lệnh này build image, bật database, sao lưu vào `backups/`, chạy các migration còn thiếu, rồi thay app tại [http://localhost:3000](http://localhost:3000). Bước nào lỗi thì dừng lại, bản đang chạy giữ nguyên. App và database tự chạy lại khi Docker khởi động.

- Dữ liệu nằm trong volume `quan-ly-nghi-phep-db`, không mất khi build lại hay `docker compose down` (kể cả `-v`). **Chỉ mất khi chạy `docker volume rm quan-ly-nghi-phep-db` hoặc xoá dữ liệu Docker Desktop**, nên hãy chép `backups/` sang máy hoặc ổ khác định kỳ.
- `npm run dev`, DBeaver...: kết nối `127.0.0.1:5435`, database `quan-ly-nghi-phep`, người dùng `postgres`, mật khẩu là `POSTGRES_PASSWORD` (đổi cổng bằng `DB_PORT`). Cổng này chỉ mở cho chính máy đó. `DATABASE_URL` trong `.env` chỉ dùng cho các lệnh chạy ngoài Docker.
- `POSTGRES_PASSWORD` chỉ có tác dụng khi tạo database lần đầu. Muốn đổi: `docker compose exec db psql -U postgres -c "\password"`, rồi sửa `POSTGRES_PASSWORD` và `DATABASE_URL` trong `.env`, chạy lại `npm run docker`.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` và `SERVER_ACTION_ALLOWED_ORIGINS` phải đặt trong `.env` (không phải `.env.local`) vì được ghi vào bản build.
- Cổng 3000 đang bận (ví dụ `npm run dev`): thêm `APP_PORT=3001` vào `.env`.
- Thư mục hoặc file mới ở gốc dự án mà app cần thì phải thêm vào `.dockerignore` (danh sách cho phép).

| Lệnh | Việc |
| --- | --- |
| `docker compose logs -f app` | Xem log |
| `docker compose ps` | Xem trạng thái |
| `docker compose stop app` | Chỉ dừng app, database vẫn chạy (để dùng `npm run dev`) |
| `docker compose down` | Dừng app và database, giữ dữ liệu |
| `npm run db:backup` | Sao lưu ngay vào `backups/` (giữ 30 bản tự động mới nhất) |
| `docker image prune` | Xoá các image cũ không còn tên (của mọi dự án) |

Khôi phục từ bản sao lưu (**ghi đè toàn bộ dữ liệu hiện tại**; lỗi giữa chừng thì không đổi gì):

```bash
docker compose stop app
docker compose cp backups/<tên-file>.dump db:/tmp/restore.dump
docker compose exec db pg_restore -U postgres -d quan-ly-nghi-phep --clean --if-exists --single-transaction /tmp/restore.dump
docker compose start app
```

Chuyển database đang chạy ở nơi khác vào Docker lần đầu: dừng app cũ, `docker volume create quan-ly-nghi-phep-db`, `docker compose up -d --wait db`, xuất bằng `pg_dump -Fc`, khôi phục bằng các lệnh trên, rồi mới `npm run docker`. Database cũ chưa có `schema_migrations` thì baseline trước khi xuất (xem mục Database).

### Đưa lên máy chủ Linux (VPS)

Máy chủ chỉ cần Docker (Compose từ 2.30), không cần Node.js hay PostgreSQL. Đã thử với RAM 2 GB. Chép mã nguồn và `.env` lên một thư mục (ví dụ `/ttv/nghi-phep`), rồi:

```bash
bash deploy.sh backups/<tên-file>.dump   # lần đầu, nạp dữ liệu có sẵn
bash deploy.sh                           # lần đầu với database mới, và MỌI lần cập nhật sau này
```

- Script tự thêm vào `.env` các giá trị còn thiếu: mật khẩu database, `CRON_SECRET`, `REMINDER_HOUR=8`, `TRUSTED_PROXY_HOPS=1`, `APP_BIND=127.0.0.1` và cổng còn trống (`APP_PORT` từ 3000, `DB_PORT` từ 5435). **Giữ kỹ file `.env` này**: mất mật khẩu thì app không vào được database.
- Đăng nhập bắt buộc qua tên miền **HTTPS**; mở `http://<IP>:3000` sẽ không đăng nhập được. Chọn một cách:
  - `cloudflared`/Nginx đã cài sẵn trên VPS: trỏ tên miền về `http://localhost:<APP_PORT>`.
  - Chưa có: thêm `COMPOSE_PROFILES=tunnel` và `TUNNEL_TOKEN=<token>` vào `.env`, chạy lại `bash deploy.sh`, rồi trên Cloudflare Zero Trust (Networks → Tunnels) trỏ tên miền về `http://app:3000`.
- Nạp dữ liệu chỉ chạy khi database còn trống, không bao giờ ghi đè.
- Sao lưu hằng ngày chạy sẵn trong dịch vụ `backup-daily`, xem mục dưới. Dòng `docker compose run --rm -T backup` đã thêm vào `crontab` trước đây thì xóa đi.

### Sao lưu ra ngoài máy chủ

Dịch vụ `backup-daily` sao lưu mỗi ngày từ 3 giờ sáng (giờ Việt Nam) vào `backups/`, rồi đẩy bản mới nhất ra ngoài bằng [rclone](https://rclone.org). Chưa cài nơi lưu ngoài thì chỉ có bản trên VPS và log có dòng CẢNH BÁO. Cài một lần, ví dụ với Google Drive:

1. Trên VPS, trong thư mục app: `docker compose build backup-daily`, rồi `docker compose run --rm --entrypoint rclone backup config`.
2. Tạo remote `gdrive`: chọn loại `drive`, scope `drive.file`. Khi hỏi *Use web browser to automatically authenticate*, chọn `n` rồi làm theo hướng dẫn trên màn hình ở một máy có trình duyệt và rclone.
3. Tạo tiếp remote `offsite`: chọn loại `crypt`, remote là `gdrive:sao-luu-nghi-phep`, tự đặt mật khẩu. Bản sao lưu có dữ liệu nhân sự nên phải mã hóa. **Cất mật khẩu này và file `.rclone/rclone.conf` ở nơi khác VPS**: mất cả hai thì không mở được bản sao lưu.
4. Thêm `OFFSITE_REMOTE=offsite:` vào `.env`, chạy `bash deploy.sh`.
5. Thử: `docker compose run --rm backup`, rồi `docker compose run --rm backup restore-test`. Phải thấy **THỬ KHÔI PHỤC ĐẠT** và số tài khoản, số đơn đúng với thực tế.

`restore-test` khôi phục vào một PostgreSQL tạm trong container riêng, không đụng database thật; nên chạy lại mỗi quý. `docker compose ps` báo `backup-daily` là `unhealthy` nghĩa là quá 26 giờ chưa có bản sao lưu trọn vẹn, xem `docker compose logs backup-daily`. Đổi số bản giữ lại bằng `BACKUP_KEEP` (trên VPS) và `OFFSITE_KEEP_DAYS` (ở ngoài).

## Web Push và nhắc việc (tùy chọn)

Tạo cặp VAPID key:

```bash
npx web-push generate-vapid-keys
```

Cấu hình ở môi trường server:

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:admin@your-company.example
```

Không đưa `VAPID_PRIVATE_KEY` vào client hoặc Git. Web Push đã được tạo sẵn trong `000_initial_database.sql` và người nhận bật thông báo trên thiết bị. Nếu không cấu hình VAPID, các luồng chính vẫn hoạt động nhưng không gửi push.

App tự nhắc các đơn chờ quá 24 giờ mỗi ngày một lần, trước 18 giờ; log ghi `[Reminder] Đã nhắc … đơn`. Admin bật, tắt và chọn giờ ở `/admin/reminders`, có hiệu lực ngay (bảng `reminder_settings`). Chưa lưu trên web thì theo `REMINDER_HOUR` (0–17, giờ Việt Nam, hoặc `off`; `deploy.sh` đặt sẵn `8`). Để trống `REMINDER_HOUR` thì máy đó không bao giờ tự nhắc, dù trên web đang bật. Chỉ đặt trên máy chủ thật: bản chạy thử có `VAPID_PRIVATE_KEY` thật sẽ nhắn tới điện thoại của nhân viên. Không cần cron; ai muốn gọi từ ngoài thì dùng `GET /api/notifications/reminders` với header `Authorization: Bearer <CRON_SECRET>`, đơn đã nhắc trong ngày không bị nhắc lại; cách gọi này không theo cài đặt tắt trên web.

### Đồng bộ bảng công từ Google Sheet

1. Trên Google Sheet, **Chia sẻ → Quyền truy cập chung** phải là **Bất kỳ ai có đường liên kết** (Người xem) và cho phép người xem tải xuống. App đọc qua link này, không cần khoá hay tài khoản Google.
2. Admin vào `/timesheet/import` → **Cài đặt đồng bộ**: dán link, đặt giờ, bật. Bấm **Đồng bộ ngay** để thử.

Mỗi lần đồng bộ, app lưu bản sao **mọi sheet, kể cả sheet ẩn** (`sheet_tabs`, xem ở `/timesheet/sheets`, chỉ Admin) và đọc mọi sheet tên theo tháng tới tháng hiện tại thành bảng công Tạm tính. Giờ chấm công vào/ra được gộp riêng vào `attendance_rows` để không mất khi file ghi số công đè lên (`lib/timesheet/merge-attendance.ts`). Công, tăng ca tạm tính từ giờ chấm theo từng nhóm (nhân viên, lái xe, bảo vệ/tạp vụ) nằm ở `lib/timesheet/work-rules.ts`, chỉ để đối chiếu, không ghi vào bảng công. Toàn bộ phần Bảng công chỉ Admin vào được (`canAccessTimesheets`).

Chấm công theo giờ (`/hourly-check`, Admin quản lý ở `/timesheet/hourly`) cần migration `029_hourly_checks.sql`. Ảnh tự xóa sau 6 hoặc 18 tháng (xem [Tự dọn dữ liệu cũ](#tự-dọn-dữ-liệu-cũ)), giờ chấm giữ nguyên. Nhân viên phải bấm **Tôi đồng ý** một lần trước khi gửi ảnh; đổi nội dung thông báo thì tăng `PHOTO_NOTICE_VERSION` (`lib/photos/rules.ts`) để hỏi lại. Camera và GPS chỉ chạy trên HTTPS; đọc giờ trên ảnh Timemark dùng Gemini. Tên đường in trên ảnh tra ở Nominatim (OpenStreetMap): máy chủ gửi tọa độ đã làm tròn ra ngoài, không kèm tên người; đổi máy chủ bằng `NOMINATIM_URL`. Luật ở `docs/LUAT-CHAM-CONG.md` mục 5.

Ai có link cũng xem và tải được **mọi sheet** trong file, kể cả sheet ẩn, nên file chỉ nên có bảng công, không để CCCD, số tài khoản hay lương. Chủ file tắt chia sẻ thì đồng bộ báo lỗi, app giữ bản gần nhất.

App tự hẹn giờ trong tiến trình Next.js (`instrumentation.ts`), không cần cron. Tới giờ mà app đang tắt thì chạy bù khi bật lại trong ngày. Lỗi mạng thử lại tối đa 3 lần, cách nhau ít nhất 10 phút.

### Tự dọn dữ liệu cũ

App tự dọn mỗi ngày một lần và ngay khi khởi động (`lib/maintenance/daily-cleanup.ts`), không cần cron:

| Dữ liệu | Giữ | Xóa thì mất gì |
|---|---|---|
| Thông báo trong chuông, kể cả chưa đọc | 3 tháng | Chỉ mất tin nhắc; đơn và lịch sử duyệt vẫn còn |
| Nhật ký trợ lý AI | 90 ngày | Câu hỏi và thống kê cũ ở trang Giám sát trợ lý AI |
| Số liệu sử dụng, số liệu dùng app | 180 ngày | Thống kê tham khảo của kỳ cũ |
| Phiên đăng nhập | Tới khi hết hạn (7 ngày) | Không mất gì |
| Ảnh chấm công theo giờ, ngày chấm đủ | 6 tháng | Ảnh; giờ chấm, vị trí và số giờ trừ vẫn còn |
| Ảnh chấm công của ngày thiếu, muộn, Admin sửa giờ hoặc có lần chấm bị xóa | 18 tháng | Như trên |
| Ảnh Timemark lúc về | 18 tháng | Ảnh; đơn, giờ về và giờ chụp vẫn còn |

Có khiếu nại thì Admin bật **Giữ ảnh** cho người đó (`/timesheet/hourly?view=holds`), ảnh không tự xóa tới khi bấm **Thôi giữ**. Đơn, lịch sử duyệt, chữ ký và nhật ký thao tác không tự xóa. Bản sao lưu còn giữ ảnh đã xóa thêm khoảng 30 ngày.

Ảnh lúc về được thu nhỏ khi lưu (cạnh dài 1280px, `lib/out-office/shrink-photo.ts`), sau khi đã đọc giờ chụp từ ảnh gốc; ảnh không đọc được giờ thì giữ bản gốc.

Xem bằng `docker compose logs app`: `[Daily Cleanup Error]` là một loại chưa dọn được, giờ sau app tự thử lại; `[Shrink Photo Error]` là không thu nhỏ được nên app lưu ảnh gốc.

Ảnh lúc về lưu từ trước khi có bước thu nhỏ vẫn là bản gốc. Thu nhỏ chúng một lần, trên VPS, trong thư mục app:

```bash
docker compose run --rm backup                                          # sao lưu trước, vì lệnh cuối ghi đè ảnh gốc
docker compose exec app node scripts/shrink-return-photos.js --dry-run  # chỉ in kết quả, không ghi
docker compose exec app node scripts/shrink-return-photos.js
```

Ảnh chưa đọc được giờ chụp, ảnh đã nhẹ và ảnh lỗi được giữ nguyên; chạy lại không sao. Sau đó ảnh gốc chỉ còn trong các bản sao lưu cũ. Muốn giữ lâu hơn thì chép bản vừa tạo sang tên khác, vì chỉ file `auto-…` mới tự xóa, ví dụ `cp backups/auto-20270102-090000.dump backups/anh-goc-luc-ve.dump`. Bản sao lưu nhẹ đi ngay; file database trên đĩa không nhỏ lại, chỗ trống được dùng cho dữ liệu mới.

## Kiểm tra chất lượng (type-check, lint, test)

Chạy trong PowerShell/cmd từ đường dẫn ổ đĩa viết HOA (`D:\quan-ly-nghi-phep`). Chạy từ Git Bash (`d:\...`) làm Vitest/Next nạp trùng module và báo lỗi khó hiểu.

| Lệnh | Việc làm |
|---|---|
| `npm run typecheck` | Kiểm tra kiểu TypeScript (cả code test) |
| `npm run lint` | ESLint (`eslint.config.mjs`, chuẩn `next/core-web-vitals` + TypeScript) |
| `npm test` | Unit test Vitest (`tests/unit/`): tính ngày nghỉ, luồng duyệt, giờ ra ngoài, phân quyền, ngày giờ VN, tìm tên |
| `npm run test:integration` | Test tích hợp (`tests/integration/`): gọi thật server action và API tải tệp, kiểm tra các tình huống bị từ chối; cần `TEST_DATABASE_URL` |
| `npm run build && npm run test:e2e` | E2E Playwright (`tests/e2e/`) trên bản build production, cổng 3100; cần `TEST_DATABASE_URL` |

E2E bao phủ: đăng nhập/đăng xuất/phân quyền; nộp đơn nghỉ → Trưởng phòng duyệt / từ chối, chặn đơn trùng ngày; đơn ra ngoài → Trưởng nhóm duyệt; thêm/sửa/xoá phòng ban và ngày lễ; các trang chính không tràn ngang ở 375px.

GitHub Actions (`.github/workflows/ci.yml`) tự chạy typecheck, ESLint và unit test mỗi lần đẩy lên `main` hoặc mở pull request. Test tích hợp và E2E vẫn chạy tay. Trước khi phát hành thay đổi trên điện thoại, thử máy thật theo `docs/KIEM-THU-DIEN-THOAI.md`.

DB của test tích hợp:

- Đặt `TEST_DATABASE_URL` (biến môi trường, `.env.local` hoặc `.env`), ví dụ `postgresql://postgres:<mật khẩu>@localhost:5432/quan_ly_nghi_phep_test`. DB chưa có thì tự tạo; **bị xoá sạch và dựng lại từ `migrations/` mỗi lần chạy**.
- Không bao giờ dùng `DATABASE_URL`. Từ chối chạy nếu: không phải localhost, tên DB không kết thúc bằng `_test`/`-test`, trùng tên DB của app, hoặc DB đã có bảng mà không do bộ test này tạo.

Dữ liệu E2E:

- Chạy trên cùng DB riêng `TEST_DATABASE_URL` như test tích hợp (cùng các chốt chặn, cũng bị xoá sạch mỗi lần chạy); không dùng `DATABASE_URL`. Không chạy đồng thời với `npm run test:integration`.
- Trước khi chạy, tự tạo tài khoản `e2e_admin`, `e2e_manager`, `e2e_lead`, `e2e_staff` (`@e2e.test`, mật khẩu ngẫu nhiên) cùng phòng ban/team `[E2E] ...`. Sau khi chạy, xoá các dữ liệu này. `E2E_KEEP_DATA=1` để giữ lại khi debug.
- Server E2E chạy với `VAPID_PRIVATE_KEY` rỗng nên không gửi Web Push thật.
- Mặc định dùng Chrome đã cài (`E2E_BROWSER_CHANNEL=msedge` hoặc `bundled` để đổi). Báo cáo lỗi kèm ảnh/trace ở `playwright-report/`, xem bằng `npx playwright show-report`.

## Dữ liệu kiểm thử

`npm run seed` chạy `scripts/seed-auth-data.js`, tạo/cập nhật tài khoản và dữ liệu demo dùng chung mật khẩu kiểm thử. Database phải có schema trước (`npm run migrate`). Script từ chối chạy trong production và yêu cầu đặt `ALLOW_DEMO_SEED=1`. Chỉ chạy trong database phát triển/thử nghiệm cô lập; không chạy trên database nhân viên thật. Sau khi kiểm thử, xóa dữ liệu demo hoặc đổi mật khẩu.

PowerShell:

```powershell
$env:ALLOW_DEMO_SEED = "1"
npm run seed
Remove-Item Env:ALLOW_DEMO_SEED
```

## Cấu trúc chính

```text
app/                         App Router: trang, Server Actions và API routes
  (dashboard)/employees/     Danh bạ nhân sự theo scope
  (dashboard)/dashboard/     Chi tiết drill-down dashboard
  (dashboard)/admin/hr/      Quản trị nhân sự
  (dashboard)/leave/         Đơn nghỉ phép
  (dashboard)/out-office/    Đơn ra ngoài
components/                  Form và giao diện
lib/auth/                    Đăng nhập, session, scope và quyền
lib/admin/                   Truy vấn/quản trị nhân sự
lib/dashboard/               Truy vấn chỉ số dashboard
lib/employees/               Truy vấn danh bạ nhân sự
lib/leave/                   Workflow, query và action nghỉ phép
lib/out-office/              Workflow, query và action đơn ra ngoài
lib/holidays/                Ngày lễ
lib/notifications/           Thông báo và Web Push
migrations/                  Schema gốc (000) và các migration, chạy bằng npm run migrate
scripts/                     Chạy migration, seed dữ liệu kiểm thử, công cụ một lần
```

## Bảo mật và vận hành

- Kiểm tra quyền và scope diễn ra ở server; không tin `user_id`, role hoặc scope do client gửi lên.
- Mật khẩu dùng bcrypt. Session token ngẫu nhiên được lưu phía server; cookie production đặt `Secure`.
- Giấy nghỉ phép lưu trong PostgreSQL, không phải URL công khai; tải giấy cần đăng nhập và quyền xem.
- Dùng tài khoản PostgreSQL quyền tối thiểu, bật HTTPS khi triển khai, quản lý secrets ngoài source và sao lưu/khôi phục định kỳ.
- Giới hạn nhập sai trong 15 phút: đăng nhập 8 lần theo IP + tài khoản, 30 lần theo IP, 50 lần theo tài khoản; đổi mật khẩu 5 lần theo tài khoản. Đăng nhập đúng không bị đếm.
- `TRUSTED_PROXY_HOPS` là số reverse proxy đứng trước app, dùng để lấy đúng IP người dùng từ `X-Forwarded-For`. Đổi giá trị thì phải khởi động lại app.
  - **Production hiện tại (Cloudflare Tunnel `cloudflared` → Next.js): đặt `1`.** Thêm một proxy nữa (ví dụ Nginx) nối IP vào `X-Forwarded-For` giữa `cloudflared` và app thì đặt `2`.
  - Máy phát triển, không có proxy: giữ `0`.
  - Khi đặt từ `1` trở lên, chỉ cho truy cập qua tunnel: chặn cổng của app trên tường lửa, vì người vào thẳng cổng đó tự điền được `X-Forwarded-For`.
- `SERVER_ACTION_ALLOWED_ORIGINS`: các host ngoài được phép gửi dữ liệu khi proxy đổi `Host` (phân cách dấu phẩy, chỉ ghi host). Production chỉ tin danh sách này; host devtunnel trong `lib/http/allowed-origins.mjs` chỉ có hiệu lực khi chạy `npm run dev`. Đặt biến trước khi build, đổi giá trị thì build lại và khởi động lại.
- Tài khoản seed, mật khẩu dùng chung và dữ liệu mẫu chỉ dành cho môi trường thử nghiệm.
