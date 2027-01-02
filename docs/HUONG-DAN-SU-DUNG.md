# Hướng dẫn sử dụng ứng dụng Quản lý nghỉ phép & ra ngoài

Tài liệu này hướng dẫn cách dùng ứng dụng theo từng vai trò. Cách đọc:

1. Mọi người đọc **Phần A**.
2. Ai được tạo đơn (kể cả Admin) đọc thêm **Phần B**.
3. Tìm đúng vai trò của mình ở **Phần C** để xem phần việc riêng.
4. Gặp vướng mắc thì xem **Phần D**.

Vai trò của bạn hiển thị ngay cạnh tên ở góc trên bên phải màn hình.

## Bảng tóm tắt: ai làm được gì

| Chức năng | Nhân viên | Trưởng nhóm | Quản lý | Kế toán | Giám đốc | Bảo vệ | Admin |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tổng quan, Danh bạ nhân sự, chuông thông báo | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Hồ sơ tài khoản (đổi mật khẩu, ảnh đại diện) | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ |
| Tạo đơn nghỉ phép, đơn ra ngoài | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem đơn của người khác | – | Trong team | Trong phòng ban | Toàn công ty | Toàn công ty | Chỉ đơn chờ xác nhận ra | Toàn công ty |
| Duyệt đơn nghỉ phép, đơn ra ngoài/về sớm | – | Đơn ra ngoài/về sớm trong team hoặc được gán trực tiếp | ✓ | – | ✓ | – | Mọi đơn đang chờ, trừ đơn của mình |
| Mở ngoại lệ thời hạn báo trước đơn nghỉ phép | – | – | – | – | ✓ | – | – |
| Nhận thông báo khai báo đi muộn | – | – | Quản lý được gán* | – | Giám đốc dự phòng* | – | Chỉ nếu được gán quản lý trực tiếp |
| Xác nhận giờ rời công ty (ra ngoài/về sớm) | – | – | – | – | – | ✓ | ✓ |
| Xác nhận nhân viên đã về (chỉ đơn ra ngoài) | – | – | Chỉ khi là người duyệt thay cho Kế toán duy nhất | ✓, trừ đơn của mình | Chỉ khi là người duyệt thay cho Kế toán duy nhất | – | Mọi đơn Bảo vệ đã xác nhận ra |
| Huỷ đơn ra ngoài/đi muộn/về sớm chưa hoàn tất của thành viên | – | ✓, trong team hoặc được gán trực tiếp | – | – | – | – | – |
| Huỷ đơn đã hoàn tất (chuyển sang "Đã huỷ") | – | – | – | ✓, trừ đơn của mình | – | – | – |
| Bảng công, dữ liệu chấm công, bảng lương | – | – | – | – | – | – | ✓ |
| Quản lý ngày lễ | – | – | – | – | – | – | ✓ |
| Quản trị nhân sự | – | – | – | – | – | – | ✓ |

\* Thông báo đi muộn gửi người quản lý được gán; nếu không có người nhận hợp lệ, hệ thống gửi Giám đốc để nắm thông tin. Thông báo không tạo yêu cầu duyệt.

---

## Phần A – Dùng chung cho mọi người

### A1. Đăng nhập và đăng xuất

1. Mở địa chỉ ứng dụng do công ty cung cấp.
2. Nhập **Tên đăng nhập** (ví dụ `hoangdm`) hoặc email đầy đủ, và **Mật khẩu**.
3. Bấm **Đăng nhập hệ thống**.

Lưu ý:

- Nhập sai nhiều lần liên tiếp, tài khoản sẽ bị tạm chặn đăng nhập. Hãy chờ một lúc rồi thử lại, hoặc liên hệ Admin.
- Một lần đăng nhập có hiệu lực 7 ngày trên thiết bị đó.
- Để thoát, bấm vào tên của bạn ở góc trên bên phải rồi chọn **Đăng xuất**. Nên đăng xuất khi dùng máy chung.

### A2. Làm quen giao diện

Menu bên trái (trên điện thoại là nút menu) gồm các mục sau. Bạn chỉ thấy những mục vai trò mình được dùng. **Trợ lý** mở bằng nút nổi, ban đầu ở góc dưới bên phải: có chữ trên máy tính và máy tính bảng, nút tròn trên điện thoại. Nhấn giữ và kéo nút tới chỗ khác nếu nó che nội dung; thả tay thì nút tự về cạnh gần nhất và lần sau vẫn ở đó. Nút tự ẩn khi cuộn xuống, cuộn lên là hiện lại. Trên điện thoại, bộ lọc và phần xuất Excel của danh sách đơn nằm trong nút **Bộ lọc danh sách** và **Xuất danh sách ra Excel / CSV**.

| Mục | Dùng để |
| --- | --- |
| **Tổng quan** | Xem số liệu trong phạm vi bạn được xem; số đơn cá nhân tính từ đầu năm. Người có quyền xem báo cáo có thể chọn kiểu xem ngày, tuần, tháng, năm hoặc khoảng tùy chọn, đồng thời lọc riêng trạng thái nghỉ phép và ra ngoài; các báo cáo tự cập nhật khi thay đổi lựa chọn. Đơn nghỉ kéo dài qua hai kỳ được tính ở cả hai kỳ. Bấm vào số liệu để mở danh sách chi tiết tương ứng. |
| **Cần xử lý** | Các đơn đang chờ bạn, kèm số lượng: duyệt đơn nghỉ phép, duyệt đơn ra ngoài; Bảo vệ xác nhận bắt đầu ra, Kế toán xác nhận đã về. Chỉ hiện khi vai trò của bạn có việc duyệt hoặc xác nhận. |
| **Nghỉ phép** | Đơn nghỉ phép của bạn, và đơn của người khác nếu vai trò của bạn được xem. Giám đốc có thêm mục **Ngoại lệ báo trước** để mở quyền nộp đơn đột xuất. |
| **Ra ngoài** | Đơn ra ngoài, khai báo đi muộn và đơn về sớm của bạn, và của người khác nếu vai trò của bạn được xem. |
| **Danh bạ nhân sự** | Tra cứu đồng nghiệp trong phạm vi bạn được xem; có ô tìm kiếm và bộ lọc phòng ban, team. |
| **Hồ sơ tài khoản** (chân menu, cạnh tên bạn) | Đổi mật khẩu, đổi ảnh đại diện. |

**Điện thoại đời cũ:** dùng được trên iPhone từ iOS 12.5 (iPhone 5s trở lên) và Android có Chrome 66 trở lên. Máy Android cũ nên vào **CH Play** cập nhật **Chrome** lên bản mới nhất.

### A3. Thông báo

Ứng dụng báo cho bạn theo hai cách:

- **Chuông ở góc trên bên phải:** luôn có. Bấm vào chuông để xem danh sách, bấm vào một thông báo để mở đúng đơn liên quan. Thông báo giữ 3 tháng rồi tự xóa; đơn vẫn còn trong danh sách đơn.
- **Thông báo đẩy** (hiện trên điện thoại/máy tính kể cả khi không mở ứng dụng): phải bật một lần trên từng thiết bị.

Cách bật thông báo đẩy:

1. Bấm nút **Bật thông báo** trên thanh đầu trang.
2. Khi trình duyệt hỏi, chọn **Cho phép**.
3. Nút đổi thành **Đã bật thông báo** là xong. Ứng dụng sẽ gửi thử một thông báo.

Ngoài ra, sau khi bạn gửi đơn hoặc khi có đơn cần xử lý, ứng dụng nhắc bật thông báo nếu thiết bị chưa bật. Bấm **✕** thì 14 ngày sau mới nhắc lại.

Trường hợp riêng:

- **iPhone/iPad (iOS 16.4 trở lên):** mở ứng dụng bằng Safari, bấm nút **Chia sẻ (↑)** → **Thêm vào MH chính**, rồi mở ứng dụng từ biểu tượng trên màn hình chính và bật thông báo ở đó.
- **Nút báo "Thông báo bị chặn":** bấm biểu tượng ổ khoá bên trái thanh địa chỉ → **Quyền** → chuyển **Thông báo** sang **Cho phép**, rồi tải lại trang. Trên iPhone: vào **Cài đặt** → tìm ứng dụng → **Thông báo** → bật **Cho phép thông báo**.
- **Nút báo "Bật tiếng chuông":** thông báo đã bật, bấm thêm một lần để có âm thanh trong lần mở này.

### A4. Hồ sơ tài khoản

Vào **Hồ sơ tài khoản** (hoặc bấm vào tên của bạn ở góc trên bên phải).

- **Đổi mật khẩu:** nhập mật khẩu hiện tại, mật khẩu mới (ít nhất 6 ký tự, khác mật khẩu cũ) và nhập lại mật khẩu mới.
- **Đổi ảnh đại diện:** bấm **Chọn ảnh**, chọn tệp JPEG, PNG hoặc WEBP, tối đa 5 MB.
- **Chữ ký mẫu:** ký vào ô **Chữ ký mẫu** rồi bấm **Lưu chữ ký mẫu**. Khi tạo đơn, ô **Chữ ký người làm đơn** dùng sẵn chữ ký mẫu này thay vì ký lại; muốn ký khác thì bấm **Ký chữ ký khác** (chữ ký ký trực tiếp trên đơn cũng được lưu làm chữ ký mẫu cho lần sau).

Tài khoản chỉ có vai trò Kế toán không có mục này: cần đổi mật khẩu thì liên hệ Admin; khi tạo đơn thì ký trực tiếp vào ô **Chữ ký người làm đơn**.

---

## Phần B – Dùng chung cho người được tạo đơn

Áp dụng cho mọi vai trò, gồm cả Admin và Bảo vệ.

Điều kiện: đơn nghỉ phép và đơn ra ngoài/về sớm cần được gán **quản lý trực tiếp**. Khai báo đi muộn không cần người duyệt nên có thể gửi dù chưa được gán quản lý. Nếu ứng dụng báo "Bạn chưa được gán người duyệt hợp lệ", hãy liên hệ Admin.

### B1. Tạo đơn nghỉ phép

1. Bấm nút tạo đơn nghỉ phép trên thanh đầu trang.
2. Chọn **Từ ngày**; **Đến ngày** tự điền theo, nghỉ nhiều ngày thì sửa lại. Ngày bắt đầu nghỉ phải cách ngày gửi đơn ít nhất **3 ngày dương lịch**, tính theo ngày tại Việt Nam (không tính theo giờ làm việc). Ví dụ: hôm nay ngày 5 thì ngày bắt đầu sớm nhất có thể chọn là ngày 8. Ngày nghỉ Chủ Nhật hoặc ngày lễ không bị trừ phép nhưng vẫn phải tuân thủ thời hạn báo trước.
3. Chọn buổi nghỉ:
   - Nghỉ trong một ngày: bấm **Cả ngày** (**1 ngày**), **Buổi sáng** hoặc **Buổi chiều** (**0,5 ngày**).
   - Nghỉ nhiều ngày: chọn **Buổi bắt đầu nghỉ** và **Buổi kết thúc nghỉ**. Ví dụ nghỉ cả thứ Hai đến sáng thứ Ba: bắt đầu sáng, kết thúc sáng = **1,5 ngày**, vẫn chỉ gửi **một đơn**.
4. Nhập **Lý do xin nghỉ phép** (ít nhất 5 ký tự). **Số điện thoại liên hệ** được điền sẵn theo đơn gần nhất, đổi số thì sửa lại.
5. Nếu cần, nhập **Ghi chú bàn giao**.
6. Ký vào ô **Chữ ký người làm đơn** (có thể dùng chữ ký mẫu đã lưu).
7. Bấm **Ký và gửi đơn nghỉ phép**, xem lại thông tin trong bảng kiểm tra rồi xác nhận gửi.

**Đang điền dở:** ứng dụng tự lưu nháp đơn nghỉ phép và đơn ra ngoài trên chính thiết bị đó, giữ tối đa 3 ngày. Mở lại trang tạo đơn là còn nội dung; bấm **Nhập lại từ đầu** nếu muốn xoá nháp. Nháp không lưu chữ ký, và tự xoá khi gửi xong hoặc khi bạn đăng xuất. Gửi lỗi hoặc mất mạng thì nội dung vẫn còn trên trang, sửa rồi gửi lại.

Nếu ngày bắt đầu nghỉ còn chưa đủ 3 ngày báo trước, ứng dụng sẽ báo ngày sớm nhất được gửi và khóa nút gửi. Hãy liên hệ Giám đốc để xin mở ngoại lệ cho đúng ngày nghỉ; sau khi được cấp, tải lại trang tạo đơn rồi gửi như bình thường. Ngoại lệ chỉ cho phép **nộp một đơn** đúng ngày bắt đầu đã chọn, không đồng nghĩa với việc đơn được duyệt.

Cách tính số ngày nghỉ:

- Thứ Hai đến thứ Bảy được tính là ngày làm việc.
- Chủ Nhật và ngày lễ không bị trừ vào ngày phép.
- Hệ thống tính theo buổi: buổi sáng hoặc buổi chiều đều tính **0,5 ngày**. Với kỳ nghỉ nhiều ngày, ngày bắt đầu chọn nghỉ từ buổi chiều sẽ giảm 0,5 ngày; ngày kết thúc chọn nghỉ đến hết buổi sáng sẽ giảm 0,5 ngày.
- Đơn đang chờ duyệt cũng được tính vào số ngày phép đã giữ chỗ của bạn.

### B2. Đơn nghỉ phép đi qua những ai

| Trường hợp | Người duyệt |
| --- | --- |
| Đơn tối đa 1 ngày và tổng nghỉ tháng không vượt 1 ngày | Quản lý trực tiếp duyệt một lần. Giám đốc cũng có thể duyệt thẳng (duyệt đè Quản lý). |
| Đơn trên 1 ngày hoặc làm tổng nghỉ tháng vượt 1 ngày | Quản lý trực tiếp duyệt trước, sau đó Giám đốc duyệt lần cuối. Giám đốc cũng có thể duyệt thẳng mà không cần chờ Quản lý. |
| Đơn của Giám đốc | Người được gán làm quản lý trực tiếp của Giám đốc duyệt một lần. |

Tổng nghỉ tháng tính theo ngày làm việc trong từng tháng, gồm các đơn đang chờ và đã duyệt; đơn bị từ chối hoặc hủy không tính. Đơn kéo dài qua nhiều tháng được phân bổ số ngày vào từng tháng. Đơn đã gửi trước đó không tự đổi luồng duyệt; khi sửa đơn còn chờ duyệt, hệ thống tính lại luồng cho đơn đó.

Đơn mới cần có chữ ký điện tử của người làm đơn. Sau khi cấp duyệt cuối cùng duyệt, đơn có chữ ký sẽ tự chuyển sang **Đã hoàn tất**; không cần nộp thêm giấy. Đơn cũ chưa có chữ ký điện tử có thể vẫn cần nộp giấy.

Ý nghĩa trạng thái đơn nghỉ phép:

| Trạng thái | Nghĩa là | Bạn cần làm gì |
| --- | --- | --- |
| Chờ duyệt | Đơn đã gửi, chưa ai xử lý | Chờ; vẫn có thể sửa hoặc huỷ |
| Chờ Giám đốc duyệt | Quản lý đã đồng ý, chờ Giám đốc | Chờ |
| Chờ nộp giấy đã ký | Đơn đã được duyệt nhưng là hồ sơ chưa có chữ ký điện tử | Chủ đơn nộp giấy (mục B3) |
| Đã hoàn tất | Đã được ký điện tử và duyệt đầy đủ, hoặc đã nộp giấy theo quy trình cũ | Không cần làm gì |
| Đã từ chối | Người duyệt không đồng ý | Mở đơn để xem lý do |

### B3. Theo dõi, sửa, huỷ đơn và nộp giấy cho hồ sơ cũ

- **Xem đơn:** vào **Nghỉ phép**, bấm vào một dòng để mở chi tiết. Cuối trang chi tiết có lịch sử: ai tạo, sửa, duyệt, từ chối và lúc nào.
- **Sửa đơn:** chỉ khi đơn còn **Chờ duyệt**. Trong trang chi tiết, ở phần **Chỉnh sửa hoặc hủy đơn**, sửa ngày, buổi nghỉ, số điện thoại hoặc lý do rồi bấm **Lưu thay đổi**.
- Nếu sửa **ngày bắt đầu nghỉ** sang ngày còn dưới 3 ngày báo trước, bạn cũng cần được Giám đốc mở ngoại lệ cho ngày mới. Sửa các thông tin khác hoặc giữ nguyên ngày bắt đầu không cần xin ngoại lệ mới.
- **Huỷ đơn:** chỉ khi đơn còn **Chờ duyệt**. Bấm **Hủy đơn nghỉ phép** trong cùng phần đó rồi xác nhận. Đơn đã huỷ bị **xoá vĩnh viễn**, không còn trong danh sách và không khôi phục được; cần thì tạo đơn mới. Số ngày phép đã giữ chỗ được trả lại.
- **Cập nhật đơn đã duyệt:** với đơn nghỉ phép đã **Hoàn tất** (hoặc **Chờ nộp giấy đã ký**), kể cả khi đã nghỉ, trang chi tiết có phần **Cập nhật đơn đã duyệt**. Bấm **Cập nhật đơn**, sửa thông tin rồi bấm **Gửi cập nhật để duyệt lại**.
  - Đơn quay về **Chờ duyệt** (gắn nhãn **Đơn cập nhật**) và được duyệt lại từ đầu theo đúng luồng như đơn mới.
  - Nếu bản cập nhật **bị từ chối**, đơn tự trở lại như bản đã duyệt trước đó, không bị mất.
  - Khi chưa ai duyệt bản cập nhật, bạn có thể sửa tiếp. Muốn thôi, bấm **Huỷ cập nhật, giữ bản đã duyệt**; nút này **không** xoá đơn.
  - Đổi ngày bắt đầu sang ngày còn dưới 3 ngày báo trước vẫn cần Giám đốc mở ngoại lệ.
- **Nộp giấy đã ký:** chỉ cần với đơn cũ chưa có chữ ký điện tử, đang ở trạng thái **Chờ nộp giấy đã ký**. Mở chi tiết đơn, chọn ảnh hoặc PDF giấy xin nghỉ đã ký rồi bấm **Nộp giấy đã ký**.
  - Ảnh PNG/JPEG: ứng dụng tự thu nhỏ, tối đa 5 MB sau khi nén.
  - PDF: tối đa 50 MB.
  - Chỉ người tạo đơn mới nộp được giấy.

### B4. Tạo khai báo đi muộn, đơn về sớm hoặc đơn ra ngoài

Trong biểu mẫu, chọn một trong ba loại. Ca làm việc là **07:30–11:40** và **13:15–18:00**; giờ nghỉ trưa và thời gian ngoài ca không tính vào thời lượng làm đơn.

- **Đi muộn:** giờ bắt đầu được cố định ở **07:30**, không thể sửa; nhập giờ kết thúc dự kiến. Khai báo này **không cần duyệt** và không chuyển vào hàng đợi Bảo vệ/Kế toán. Quản lý nhận thông báo để nắm tình hình.
- **Về sớm:** giờ kết thúc được cố định ở **18:00**, không thể sửa; nhập giờ bắt đầu rời công ty. Đơn cần Quản lý trực tiếp hoặc Giám đốc duyệt.
- **Ra ngoài:** nhập giờ bắt đầu và giờ kết thúc dự kiến, chọn mục đích **Việc công** hoặc **Việc riêng**. Có nút nhanh **Bây giờ**, **+1 giờ**, **+1,5 giờ**, **+2 giờ**. Đơn cần được duyệt trước khi ra ngoài.

Đơn **Việc riêng**, **Đi muộn** và **Về sớm** không được vượt quá **4 giờ làm việc**. Đơn **Việc công** không áp dụng giới hạn này. Khi tính thời lượng, hệ thống chỉ tính phần giao với hai ca làm nêu trên.

Với cả ba loại, nhập nội dung lý do và ký vào ô **Chữ ký người làm đơn**; xem lại thông tin rồi xác nhận gửi. Ứng dụng không cho tạo đơn có khung giờ trùng với một đơn khác của bạn.

**Quy trình đơn ra ngoài:**

1. Quản lý trực tiếp duyệt đơn; Giám đốc có thể duyệt đè. Chỉ ra ngoài sau khi đơn đã được duyệt.
2. Khi thực tế chuẩn bị rời công ty, xuất trình đơn đã duyệt cho Bảo vệ. Bảo vệ (hoặc Admin) vào **Cần xử lý → Xác nhận bắt đầu ra**; hệ thống lưu thời điểm thực tế và tài khoản xác nhận.
3. Khi quay lại làm việc, nhân viên mở đơn và tải **ảnh Timemark** vừa chụp (bấm **Chọn ảnh Timemark**; lần đầu phải đọc thông báo và bấm **Tôi đồng ý**); đơn tự hoàn tất. Ảnh giữ 18 tháng rồi tự xóa, đơn và giờ về vẫn còn. Hoặc Kế toán (hoặc Admin) vào **Cần xử lý → Xác nhận đã về** để hoàn tất; không cần nộp giấy. Nếu người xin là Kế toán duy nhất đang hoạt động, Quản lý/Giám đốc đã duyệt đơn có thể xác nhận thay.

Khi đơn đã duyệt mà chưa xong, trang **Tổng quan** nhắc bước tiếp theo (đưa Bảo vệ xem đơn, tải ảnh Timemark khi quay lại); bấm vào để mở đúng đơn.

**Về sau 18:00 và tăng ca (đơn ra ngoài):**

- 18:00 là hết giờ hành chính. Về sau 18:00 thì đơn vẫn ghi giờ về và số phút lệch so với giờ đăng ký, nhưng **không tính về muộn**.
- Thời gian ở ngoài sau 18:00 là **tăng ca**: tối đa 1 giờ với nhân viên thường, 3 giờ với lái xe, tạp vụ, bảo vệ (HR/Admin cài cho từng người).
- Giờ về: tải ảnh Timemark thì lấy giờ chụp ảnh (EXIF, hoặc giờ Timemark in trên ảnh; không đọc được thì giờ tải); Kế toán xác nhận thì lấy giờ Kế toán ghi nhận.

**Quy trình đơn về sớm:** sau khi được duyệt, xuất trình đơn cho Bảo vệ lúc rời công ty. Bảo vệ (hoặc Admin) xác nhận thời điểm thực tế tại **Xác nhận bắt đầu ra**; đơn tự chuyển sang **Hoàn tất**, không qua hàng đợi Kế toán.

**Đổi kế hoạch về sớm:** khi đơn về sớm đã duyệt mà Bảo vệ chưa xác nhận rời công ty, người nộp mở chi tiết đơn, mục **Thay đổi kế hoạch về sớm**: **Hủy đơn về sớm** (nhập lý do, đơn chuyển Đã hủy) hoặc **Đổi thành đơn ra ngoài** (giữ giờ ra, nhập giờ dự kiến quay lại và mục đích; đơn quay về **Chờ duyệt**, phải được duyệt lại, sau đó đi theo quy trình đơn ra ngoài). Người duyệt, Trưởng nhóm và Bảo vệ nhận thông báo. Đơn đã **Hoàn tất** thì chỉ Kế toán hủy được.

**Trưởng nhóm hủy đơn:** Trưởng nhóm hủy được đơn ra ngoài, khai báo đi muộn và đơn về sớm **chưa hoàn tất** (Chờ duyệt, Đã duyệt, Đã ghi nhận) của thành viên team mình phụ trách hoặc người có mình là quản lý trực tiếp: mở chi tiết đơn, bấm **Hủy đơn**, nhập lý do. Đơn chuyển **Đã hủy**; người nộp, quản lý trực tiếp và Bảo vệ (nếu đơn đã duyệt) nhận thông báo.

| Trạng thái | Nghĩa là | Bạn cần làm gì |
| --- | --- | --- |
| Đã ghi nhận | Khai báo đi muộn đã được lưu, không cần duyệt | Không cần thao tác thêm |
| Chờ duyệt | Đơn về sớm/ra ngoài đã gửi, chưa được duyệt | Chờ; có thể sửa hoặc huỷ khi còn chờ |
| Đã duyệt - Chờ xác nhận quy trình ra/về | Đơn ra ngoài đã duyệt; Bảo vệ/Admin cần ghi nhận giờ ra, sau đó Kế toán/Admin xác nhận khi nhân viên quay lại | Thực hiện đúng bước tiếp theo trong quy trình |
| Đã duyệt - Chờ Bảo vệ xác nhận rời công ty | Đơn về sớm đã duyệt, đang chờ Bảo vệ/Admin ghi nhận giờ rời công ty | Xuất trình đơn khi rời công ty; không về nữa thì tự hủy hoặc đổi thành đơn ra ngoài trước khi Bảo vệ xác nhận |
| Hoàn tất | Đơn ra ngoài đã được xác nhận về, hoặc đơn về sớm đã được Bảo vệ/Admin xác nhận rời công ty | Không cần làm gì |
| Đã từ chối | Người duyệt không đồng ý | Mở đơn để xem lý do |

Vào **Ra ngoài** để xem các khai báo/đơn. Người nộp tự sửa hoặc huỷ được đơn ra ngoài/về sớm còn **Chờ duyệt** (huỷ lúc này là xoá vĩnh viễn), và hủy/đổi đơn về sớm đã duyệt khi Bảo vệ chưa xác nhận. Các trường hợp khác chưa hoàn tất (đơn ra ngoài đã duyệt, khai báo đi muộn) nhờ Trưởng nhóm hủy; đơn Hoàn tất do Kế toán hủy.

### B5. Thông báo bạn sẽ nhận về đơn của mình

- Đơn nghỉ phép: khi đơn qua cấp Quản lý, khi được duyệt đầy đủ hoặc bị từ chối. Đơn cũ cần nộp giấy sẽ có thông báo riêng.
- Đi muộn: quản lý nhận thông báo ghi nhận; không có bước duyệt.
- Đơn về sớm/ra ngoài: khi được duyệt, khi cần Bảo vệ ghi nhận thời điểm rời công ty, khi Kế toán cần xác nhận đã về (chỉ đơn ra ngoài), và khi bị từ chối/hoàn tất.

---

## Phần C – Riêng từng vai trò

Một nhân viên có thể được cấp nhiều vai trò trong **Quản trị nhân sự**. Quyền của các vai trò được cộng dồn; vai trò được chọn là **Vai trò chính** tiếp tục dùng để hiển thị và phân loại nghiệp vụ. Các vai trò đặc biệt như Giám đốc và Admin vẫn tuân theo giới hạn cấp quyền hiện hành.

### C1. Nhân viên

Không có chức năng riêng. Bạn dùng toàn bộ Phần A và Phần B.

- Chỉ xem được đơn của chính mình.

### C2. Trưởng nhóm

Dùng Phần A và Phần B, cộng thêm:

- **Xem đơn trong team:** vào **Nghỉ phép → Đơn trong team** hoặc **Ra ngoài → Đơn trong team** để theo dõi ai nghỉ, ai ra ngoài. Có bộ lọc để thu hẹp danh sách.
- **Duyệt đơn ra ngoài/về sớm:** vào **Cần xử lý → Duyệt đơn ra ngoài** để duyệt hoặc từ chối đơn của thành viên các team bạn phụ trách (có thể nhiều team), hoặc người được gán bạn làm quản lý trực tiếp. Quyền này không áp dụng cho đơn nghỉ phép.
- Nếu không thấy đơn của thành viên, có thể tài khoản của bạn chưa được gán **Team phụ trách**; liên hệ Admin.

### C3. Quản lý

Dùng Phần A và Phần B, cộng thêm:

**Xem đơn trong phòng ban:** vào **Nghỉ phép → Đơn phòng ban** hoặc **Ra ngoài → Đơn phòng ban**.

**Duyệt đơn nghỉ phép:**

1. Khi có đơn mới, bạn nhận thông báo; số đơn đang chờ hiện cạnh mục **Duyệt đơn nghỉ phép** trong menu.
2. Vào **Cần xử lý → Duyệt đơn nghỉ phép**, mở đơn cần xử lý.
3. Bấm **Phê duyệt** (có thể ghi chú) rồi **Đồng ý phê duyệt**; hoặc bấm **Từ chối**, nhập lý do (ít nhất 5 ký tự) rồi **Xác nhận từ chối**.

Kết quả sau khi bạn duyệt:

- Đơn không cần Giám đốc: nếu là đơn mới có chữ ký điện tử, đơn tự chuyển sang **Đã hoàn tất**; hồ sơ cũ chưa có chữ ký chuyển sang **Chờ nộp giấy đã ký** để chủ đơn bổ sung giấy.
- Đơn cần Giám đốc (do số ngày của đơn hoặc tổng nghỉ trong tháng): chuyển sang **Chờ Giám đốc duyệt**. Sau khi Giám đốc duyệt, đơn mới có chữ ký điện tử tự hoàn tất; đơn cũ chưa có chữ ký sẽ chờ chủ đơn nộp giấy. Nếu Giám đốc đã duyệt thẳng trước bạn, đơn sẽ không còn trong danh sách chờ của bạn.

**Duyệt đơn ra ngoài:**

1. Vào **Cần xử lý → Duyệt đơn ra ngoài**, mở đơn ra ngoài hoặc đơn về sớm đang chờ.
2. Bấm **Duyệt cho đi** rồi **Duyệt cho ra ngoài**; hoặc **Từ chối**, nhập lý do rồi **Xác nhận từ chối**.
3. Sau khi duyệt đơn ra ngoài/về sớm, Bảo vệ nhận thông báo. Với đơn ra ngoài, sau khi xác nhận giờ ra, Kế toán (hoặc người duyệt thay theo ngoại lệ bên dưới) nhận thông báo chờ xác nhận lúc nhân viên quay lại. Đơn về sớm tự hoàn tất ngay sau khi Bảo vệ xác nhận thời điểm rời công ty.

Lưu ý: bạn nhận đơn của những người được gán bạn làm **quản lý trực tiếp**. Danh sách "Đơn phòng ban" có thể có người trong phòng nhưng do người khác duyệt.

### C4. Kế toán

Dùng Phần A (trừ Hồ sơ tài khoản) và Phần B, cộng thêm:

- **Xem toàn bộ đơn công ty:** vào **Nghỉ phép → Toàn bộ đơn công ty** hoặc **Ra ngoài → Toàn bộ đơn công ty** để đối soát ngày nghỉ, giờ ra ngoài.
- Vào **Cần xử lý → Xác nhận đã về** để xem và xác nhận các đơn ra ngoài đã duyệt của toàn công ty (không gồm đơn về sớm). Bấm **Xác nhận đã quay lại** là lấy giờ hiện tại; cần giờ khác hoặc ghi chú thì bấm **Về vào giờ khác hoặc thêm ghi chú**.
- Sau khi Bảo vệ/Admin xác nhận giờ ra, Kế toán (hoặc Admin) nhận thông báo chờ xác nhận lúc nhân viên quay lại; đơn chờ quá 24 giờ được ứng dụng tự nhắc lại mỗi ngày.
- Với đơn đã hoàn tất, có thể đối chiếu giờ kết thúc đăng ký với thời điểm xác nhận (hoặc giờ nộp giấy của hồ sơ cũ).
- Khi xác nhận muộn, bấm **Về vào giờ khác hoặc thêm ghi chú** rồi nhập **Giờ về thực tế**; nếu lệch giờ bấm quá 5 phút phải ghi lý do. Ô **tăng ca** trên Tổng quan cho tổng phút tăng ca sau 18:00 và số đơn ảnh cần xem lại giờ.
- Không thể tự xác nhận đơn ra ngoài của chính mình. Nếu công ty chỉ có một Kế toán đang hoạt động, người đã duyệt đơn đó xác nhận thay.
- Danh bạ nhân sự hiển thị toàn công ty.
- **Huỷ đơn đã hoàn tất:** khi đơn không còn đúng thực tế (ví dụ đã xin nghỉ nhưng vẫn đi làm), mở chi tiết đơn nghỉ phép **Hoàn tất**/**Chờ nộp giấy đã ký**, hoặc đơn ra ngoài/đi muộn/về sớm **Hoàn tất**. Ở phần **Huỷ đơn đã hoàn tất**, bấm **Huỷ đơn**, nhập lý do (ít nhất 5 ký tự) rồi **Xác nhận huỷ đơn**.
  - Đơn chuyển sang **Đã huỷ**, vẫn xem được, không tính vào ngày phép, lịch vắng và thống kê. Ngày phép đã dùng được trả lại.
  - Người nộp nhận thông báo kèm lý do; trang chi tiết và lịch sử đơn ghi rõ ai huỷ, lúc nào, lý do.
  - Không huỷ được đơn của chính mình, đơn chưa hoàn tất hoặc đã từ chối. Huỷ xong không hoàn tác được trên giao diện.

### C5. Giám đốc

Dùng Phần A và Phần B, cộng thêm:

**Xem toàn công ty:** **Nghỉ phép → Toàn bộ đơn công ty**, **Ra ngoài → Toàn bộ đơn công ty**; trang Tổng quan và Danh bạ nhân sự cũng hiển thị toàn công ty.

**Nhận thông báo khi có đơn mới:** mỗi khi có người tạo đơn nghỉ phép hoặc đơn ra ngoài, Giám đốc nhận thông báo ngay, kèm tên người tạo và thời gian. Ví dụ: "Nguyễn Văn A vừa tạo đơn nghỉ phép – 1 ngày, 05/12/2026". Có hai loại:

- Thông báo **để biết**: đơn nghỉ không cần Giám đốc và đơn ra ngoài. Không cần thao tác gì.
- Thông báo **cần duyệt**: đơn nghỉ trên 1 ngày hoặc làm tổng nghỉ trong tháng vượt 1 ngày, và đơn của những người được gán Giám đốc làm quản lý trực tiếp.

Để nhận được trên điện thoại, hãy bật thông báo đẩy theo mục A3.

**Duyệt đơn nghỉ phép:** vào **Cần xử lý → Duyệt đơn nghỉ phép**. Thao tác giống Quản lý (mục C3). Với đơn cần Giám đốc, Giám đốc có hai cách:

- Chờ Quản lý duyệt trước, rồi duyệt lần cuối khi đơn ở trạng thái **Chờ Giám đốc duyệt**.
- Duyệt thẳng khi đơn còn **Chờ duyệt**; đơn sẽ bỏ qua bước Quản lý.

**Duyệt đè Quản lý với mọi đơn nghỉ phép:** Giám đốc duyệt hoặc từ chối thẳng được **mọi** đơn nghỉ phép đang **Chờ duyệt** của nhân viên, kể cả đơn 1 ngày hoặc nửa ngày vốn chỉ cần Quản lý. Duyệt xong là đơn hoàn tất, Quản lý không cần duyệt nữa. Các đơn không cần Giám đốc **không** hiện trong hàng chờ duyệt của Giám đốc: mở từ **Nghỉ phép → Toàn bộ đơn công ty** (lọc **Chờ duyệt**) hoặc từ thông báo "để biết", rồi bấm duyệt ở trang chi tiết.

**Duyệt đơn ra ngoài:** tại **Cần xử lý → Duyệt đơn ra ngoài**, Giám đốc có thể xem và duyệt hoặc từ chối mọi đơn đang chờ của nhân viên, kể cả đơn được gán cho Quản lý trực tiếp. Giám đốc không thể tự duyệt đơn của mình; đơn của Giám đốc khác do quản lý trực tiếp của người đó hoặc Admin duyệt.

**Đơn của chính Giám đốc:** Giám đốc vẫn tạo đơn như Phần B. Đơn do người được gán làm quản lý trực tiếp của Giám đốc duyệt một lần; Giám đốc không tự duyệt đơn của mình.

**Mở ngoại lệ thời hạn báo trước:** khi nhân viên có việc đột xuất và cần gửi đơn nghỉ trong vòng 3 ngày, vào **Nghỉ phép → Ngoại lệ báo trước**:

1. Chọn đúng nhân viên và **ngày bắt đầu nghỉ** của đơn.
2. Nhập lý do mở ngoại lệ nếu cần (không bắt buộc), rồi bấm **Mở quyền nộp một đơn**.
3. Báo nhân viên tải lại trang tạo đơn. Nhân viên cần gửi đơn trong ngày nghỉ đã được mở; quyền tự hết hạn vào cuối ngày đó.

Mỗi ngoại lệ chỉ dùng được một lần cho đúng nhân viên và ngày bắt đầu đã chọn. Ứng dụng lưu người cấp, thời điểm và lý do. Đơn sau khi gửi vẫn theo luồng duyệt thông thường; Giám đốc không thể dùng chức năng này để tự duyệt đơn. Chỉ tài khoản có vai trò **Giám đốc** mới thấy và sử dụng mục này.

### C6. Admin

Dùng Phần A và Phần B, cộng thêm:

- **Xem toàn công ty:** xem danh bạ, báo cáo, đơn nghỉ phép và đơn ra ngoài trong toàn công ty.
- **Duyệt hoặc từ chối mọi đơn đang chờ:** vào hàng đợi duyệt tương ứng. Admin có thể duyệt trực tiếp, bỏ qua cấp duyệt thông thường.
- **Xác nhận giờ ra và đã về:** vào **Cần xử lý → Xác nhận bắt đầu ra** hoặc **Cần xử lý → Xác nhận đã về** để xử lý đơn của người khác; khi xác nhận đã về có thể nhập giờ về thực tế và ghi chú (lệch giờ bấm quá 5 phút phải ghi lý do). Không thể tự duyệt hoặc tự xác nhận đơn của chính mình.
- **Quản trị nhân sự và ngày lễ:** dùng các mục quản trị để cập nhật nhân sự, phòng ban, team, hạn mức nghỉ và ngày lễ. Việc cấp vai trò Admin vẫn giới hạn theo chính sách tài khoản hệ thống.
- Đơn cá nhân của Admin vẫn cần được gán **quản lý trực tiếp**; đơn đó do người khác duyệt theo quy trình, Admin không tự duyệt.

**Bảng lương** (mục **Bảng công → Bảng lương**, chỉ Admin xem được): lương tạm tính từng tháng của từng phòng ban, tính từ bảng công theo mẫu phiếu lương của Kế toán. Chọn phòng ban, lần đầu nhập mức lương chung của phòng rồi bấm **Lưu mức lương**; khi đổi mức, chọn **Áp dụng từ tháng** để các tháng trước giữ mức cũ. Bấm tên chức vụ để xem riêng và nhập mức cho chức vụ đó. Người có lương khác thì mở **Mức lương riêng** ở cuối phiếu của họ. Hệ số tăng ca, Chủ nhật, ngày lễ, BHXH, công đoàn và tiền chuyên cần sửa ở khung **Hệ số tính lương**, riêng cho từng phòng. Bấm **Công từng ngày** để xem giờ công của từng người. Lương chính thức vẫn theo Kế toán.

**Nhắc đơn chờ** (mục **Nhắc đơn chờ**): bật, tắt hoặc đổi giờ ứng dụng tự nhắc người xử lý các đơn chờ quá 24 giờ, từ 00:00 tới 17:00. Bấm **Lưu cài đặt** là có hiệu lực ngay. Mỗi đơn chỉ nhắc một lần mỗi ngày; hôm nay đã nhắc rồi thì giờ mới áp dụng từ ngày mai.

**Số liệu sử dụng** (mục **Số liệu sử dụng**): xem mọi người mở form, gửi được, bị từ chối hay gặp lỗi mạng bao nhiêu lần, bằng loại máy nào, điền mất bao lâu. Số liệu ẩn danh: không lưu tên, IP, nội dung đơn hay giờ gửi; tự xoá sau 180 ngày.

**Đánh giá hành vi** (mục **Đánh giá hành vi**, chỉ Admin xem được): lọc theo **ngày, tuần, tháng, năm** hoặc **từ ngày – đến ngày**, theo **phòng ban** và theo **từng người**, rồi xem theo năm phần:

- **Nhân viên:** mỗi người có mức **Bình thường**, **Theo dõi** (mặc định từ 3 dấu hiệu trong kỳ) hoặc **Cần chú ý** (từ 5), kèm lý do. Kỳ dài hơn 31 ngày thì lấy tháng có nhiều dấu hiệu nhất. Dấu hiệu gồm đi muộn, về sớm, ra ngoài việc riêng về trễ, xin nghỉ gấp cần ngoại lệ, tự hủy đơn đã duyệt, một đơn sửa từ 2 lần, bị từ chối, ảnh xác nhận về thiếu giờ chụp hoặc lệch quá 30 phút. Bấm vào một người để xem biểu đồ theo tháng và mở từng đơn trong kỳ. **Tải Excel** lấy đúng danh sách theo bộ lọc đang chọn.
- **Đi muộn, về sớm không làm đơn** (nằm trong phần Nhân viên): app so giờ chấm công với giờ làm (mặc định 07:30 – 18:00, cho phép lệch 5 phút) và báo khi không có đơn nào giải thích. Không xét Chủ nhật, ngày lễ, ca đêm, ngày thiếu giờ vào hoặc giờ ra, ngày có đơn nghỉ, các bộ phận theo ca (Bảo vệ, Lái xe, Lễ tân, Tạp vụ). Người có giờ làm riêng: mở trang của người đó, bấm **Không đối chiếu người này**.
- **Chủ nhật và ngày lễ** không tính đi muộn, về sớm, dù có làm đơn hay không.
- **Phòng ban:** trung bình dấu hiệu mỗi người của từng phòng, so với kỳ trước.
- **Làm tốt:** những người nhiều tháng liên tiếp không có dấu hiệu nào (mặc định từ 2 tháng trọn vẹn).
- **Người duyệt:** đơn đang chờ quá 24 giờ và tốc độ duyệt của từng người.
- **Dùng app:** ngày gần nhất và các mục mỗi người đã mở. App chỉ lưu người dùng mở mục nào trong ngày nào, không lưu giờ, loại máy hay nội dung; giữ 180 ngày và không tính vào mức đánh giá.

Ngoài ra:

- **Ghi chú nhắc nhở** (trên trang của từng người): ghi ngày đã trao đổi, lý do và ngày hẹn xem lại. Tới ngày hẹn, tên người đó hiện ở đầu trang Đánh giá hành vi. App so số dấu hiệu trước và sau lần trao đổi. Nhân viên không thấy ghi chú.
- **Cài đặt** (nút ở góc trên): đổi ngưỡng, tắt bớt loại dấu hiệu, đổi giờ làm, số phút cho phép lệch, bộ phận được đối chiếu. Thay đổi tính lại cho cả các tháng cũ.
- **Tóm tắt hằng tháng:** từ 8 giờ sáng ngày 1, Admin nhận thông báo ai mới lên mức Cần chú ý và ai đã cải thiện trong tháng trước.

**Quản lý ngày lễ** (mục **Quản lý ngày lễ**):

- Thêm ngày lễ: nhập **Tên ngày lễ**, **Từ ngày**, **Đến ngày** rồi lưu.
- Sửa hoặc xoá ngày lễ đã có trong danh sách.
- Ngày lễ đang hoạt động sẽ không bị trừ vào ngày phép khi nhân viên tạo đơn.

**Quản trị nhân sự** (mục **Quản trị nhân sự**), gồm ba phần:

| Phần | Làm được gì |
| --- | --- |
| **Nhân viên** | Tạo hồ sơ kèm tài khoản đăng nhập (mật khẩu khởi tạo ít nhất 6 ký tự); sửa họ tên, email, mã nhân viên, vai trò, chức vụ, phòng ban, team, **quản lý trực tiếp**, trạng thái nhân sự; **team phụ trách** (chỉ hiện khi có vai trò Trưởng nhóm, chọn được nhiều team); đặt lại mật khẩu; khoá tài khoản; xoá nhân viên chưa phát sinh dữ liệu. Có ô tìm theo tên, email, mã nhân viên và bộ lọc. |
| **Phòng ban & team** | Thêm, đổi tên phòng ban và team. Chỉ xoá được khi không còn nhân sự hay team bên trong. |
| **Hạn mức nghỉ phép** | Đặt số ngày phép theo từng nhân viên, từng năm. Hạn mức được kiểm tra khi nhân viên tạo hoặc sửa đơn. |

Những điều cần nhớ khi quản trị nhân sự:

- **Quản lý trực tiếp** quyết định ai duyệt đơn của một người. Nhân viên chưa được gán quản lý trực tiếp sẽ không tạo được đơn.
- Một người không thể là quản lý trực tiếp của chính mình.
- Không cấp hoặc đổi vai trò Giám đốc từ trang này.
- Không tự khoá, tự xoá, tự đổi vai trò tài khoản đang đăng nhập. Đổi mật khẩu của chính mình thì vào **Hồ sơ tài khoản**.

### C7. Bảo vệ

Dùng Phần A và Phần B (Bảo vệ được tạo đơn nghỉ phép, đơn ra ngoài/về sớm và khai báo đi muộn như nhân viên), cộng thêm:

- Khi được thông báo đơn đã duyệt, vào **Cần xử lý → Xác nhận bắt đầu ra**.
- Đối chiếu đơn nhân viên xuất trình với người đang ra khỏi công ty, sau đó bấm xác nhận tại thời điểm thực tế rời đi. Hệ thống tự lưu giờ và tài khoản Bảo vệ; không xác nhận trước hoặc thay cho người khác.
- Đơn ra ngoài/về sớm đã được Quản lý/Giám đốc duyệt mới xuất hiện. Sau khi xác nhận đơn ra ngoài, đơn chuyển sang hàng đợi **Xác nhận đã về** của Kế toán; đơn về sớm tự hoàn tất và không chuyển qua Kế toán. Admin cũng có thể xử lý các bước xác nhận này.
- Bảo vệ không tự xác nhận giờ ra cho đơn của chính mình.
- Bảo vệ không xem được danh sách đơn của người khác ngoài hàng đợi xác nhận, không duyệt đơn và không quản lý ngày lễ.

---

## Phần D – Câu hỏi thường gặp

**Tôi quên mật khẩu.**
Ứng dụng không có chức năng tự lấy lại mật khẩu. Liên hệ Admin để được đặt mật khẩu mới, sau đó vào Hồ sơ tài khoản để đổi lại.

**Tôi không tạo được đơn, ứng dụng báo "chưa được gán người duyệt hợp lệ".**
Tài khoản của bạn chưa có quản lý trực tiếp, hoặc người đó đã bị khoá. Liên hệ Admin.

**Ứng dụng báo đơn nghỉ phép phải gửi trước 3 ngày.**
Đây là thời hạn báo trước theo ngày dương lịch tại Việt Nam. Nếu có việc đột xuất, liên hệ Giám đốc để mở ngoại lệ cho đúng ngày bắt đầu nghỉ; sau đó tải lại trang tạo đơn. Ngoại lệ không thay thế bước duyệt đơn.

**Tôi không nhận được thông báo trên điện thoại.**
Kiểm tra lần lượt: đã bấm **Bật thông báo** trên chính thiết bị đó chưa; trình duyệt có đang chặn thông báo không; trên iPhone đã thêm ứng dụng ra màn hình chính chưa (xem mục A3). Thông báo trong chuông thì luôn có, kể cả khi chưa bật thông báo đẩy.

**Tôi muốn sửa đơn nhưng không thấy phần chỉnh sửa.**
Chỉ sửa hoặc huỷ được khi đơn còn **Chờ duyệt**. Đơn nghỉ phép đã hoàn tất thì dùng **Cập nhật đơn đã duyệt** (bất cứ lúc nào, kể cả đã nghỉ); đơn sẽ được duyệt lại theo luồng. Đơn đang ở giữa luồng duyệt (đã qua cấp Quản lý nhưng chưa hoàn tất) thì hãy trao đổi trực tiếp với người duyệt.

**Đơn nghỉ phép đã được duyệt nhưng đang "Chờ nộp giấy đã ký".**
Đây thường là hồ sơ cũ chưa có chữ ký điện tử. Chủ đơn cần nộp ảnh hoặc PDF giấy xin nghỉ đã ký (mục B3); đơn mới có chữ ký điện tử sẽ tự hoàn tất sau khi được duyệt đầy đủ.

**Tôi là Quản lý nhưng không thấy đơn của nhân viên trong danh sách duyệt.**
Đơn chỉ đến bạn khi nhân viên đó được gán bạn làm quản lý trực tiếp. Với đơn cần Giám đốc, có thể Giám đốc đã duyệt thẳng. Kiểm tra trong **Đơn phòng ban**, nếu vẫn thiếu thì liên hệ Admin.

**Số ngày nghỉ ứng dụng tính khác với tôi tự đếm.**
Ứng dụng không tính Chủ Nhật và ngày lễ, nhưng có tính thứ Bảy.

**Tôi cần xem giấy xác nhận đã nộp theo quy trình cũ.**
Mở chi tiết đơn ra ngoài đã hoàn tất. Nếu đơn có tệp được lưu trước đây, bạn vẫn có thể tải tệp tại phần thông tin hoàn tất.
