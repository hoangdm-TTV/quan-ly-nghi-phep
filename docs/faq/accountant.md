# FAQ Kế toán

Câu hỏi thường gặp riêng của Kế toán (vai trò ACCOUNTANT). Kế toán dùng chức năng tạo đơn của Nhân viên (xem docs/faq/staff.md), **xem toàn công ty ở chế độ chỉ đọc**, **xác nhận nhân viên đã về** với đơn ra ngoài và **huỷ đơn đã hoàn tất**. Kế toán không duyệt đơn; tài khoản chỉ có vai trò Kế toán không có mục Hồ sơ tài khoản (được gán thêm vai trò khác thì có).

## Kế toán – Quyền và phạm vi

**H:** Kế toán được làm những gì?
**Đ:** Tạo đơn cá nhân; xem toàn bộ đơn nghỉ phép, đơn ra ngoài, báo cáo và danh bạ toàn công ty; xác nhận nhân viên đã về với đơn ra ngoài; huỷ đơn đã hoàn tất của người khác.

**H:** Phạm vi dữ liệu của Kế toán là gì?
**Đ:** Toàn công ty, để đối soát và xác nhận đơn ra ngoài. Trên Tổng quan hiển thị "Toàn công ty (đối soát và xác nhận đơn ra ngoài)".

**H:** Kế toán có duyệt đơn nghỉ phép không?
**Đ:** Không. Kế toán chỉ xem đơn nghỉ phép ở chế độ chỉ đọc; người duyệt là Quản lý, Giám đốc hoặc Admin.

**H:** Kế toán có duyệt đơn ra ngoài không?
**Đ:** Không. Kế toán chỉ xác nhận nhân viên đã về sau khi đơn đã được duyệt và Bảo vệ đã xác nhận giờ ra.

**H:** Kế toán có xác nhận giờ ra không?
**Đ:** Không. Giờ rời công ty do Bảo vệ hoặc Admin xác nhận.

**H:** Kế toán có mở ngoại lệ báo trước không?
**Đ:** Không. Chỉ Giám đốc mở ngoại lệ báo trước.

**H:** Kế toán có quản lý ngày lễ, hạn mức phép không?
**Đ:** Không. Ngày lễ, hạn mức và hồ sơ nhân sự do Admin quản lý.

**H:** Menu của Kế toán có những mục gì?
**Đ:** Tổng quan; Nghỉ phép (Đơn của tôi, Toàn bộ đơn công ty); Ra ngoài (Đơn của tôi, Toàn bộ đơn công ty, Xác nhận đã về); Bảng công (Công của tôi, Bảng công công ty, Quản lý bảng công); Danh bạ nhân sự. Tài khoản chỉ có vai trò Kế toán không có Hồ sơ tài khoản.

**H:** Sao Kế toán không có mục Hồ sơ tài khoản?
**Đ:** Theo thiết kế, tài khoản chỉ có vai trò Kế toán không có trang Hồ sơ tài khoản (được gán thêm vai trò khác thì có). Cần đổi mật khẩu, liên hệ Admin.

**H:** Kế toán đổi mật khẩu thế nào?
**Đ:** Tài khoản chỉ có vai trò Kế toán không tự đổi trong ứng dụng: liên hệ Admin để đặt mật khẩu mới. Nếu được gán thêm vai trò khác, tự đổi trong **Hồ sơ tài khoản**.

**H:** Kế toán lưu chữ ký mẫu ở đâu?
**Đ:** Tài khoản chỉ có vai trò Kế toán không có trang Hồ sơ tài khoản nên không lưu trước được. Lần đầu tạo đơn, ký trực tiếp vào ô **Chữ ký người làm đơn**; chữ ký này được tự lưu làm chữ ký mẫu, các lần sau ô chữ ký dùng sẵn chữ ký đó. Muốn ký khác thì bấm **Ký chữ ký khác**.

## Kế toán – Xem đơn toàn công ty

**H:** Xem toàn bộ đơn nghỉ phép công ty ở đâu?
**Đ:** **Nghỉ phép → Toàn bộ đơn công ty**.

**H:** Xem toàn bộ đơn ra ngoài công ty ở đâu?
**Đ:** **Ra ngoài → Toàn bộ đơn công ty**.

**H:** Lọc đơn toàn công ty theo phòng ban, nhân viên?
**Đ:** Dùng **Bộ lọc danh sách**: nhân viên, phòng ban, team, trạng thái và khoảng ngày.

**H:** Xuất danh sách đơn để đối soát chấm công?
**Đ:** Trong **Toàn bộ đơn công ty**, lọc trạng thái, chọn **Xuất từ ngày** / **Đến ngày** (tối đa 366 ngày mỗi lần) rồi bấm **Xuất CSV**; tệp `don-nghi-phep.csv` hoặc `don-ra-ngoai.csv`.

**H:** Xuất danh sách nghỉ phép tháng này để tính lương?
**Đ:** **Nghỉ phép → Toàn bộ đơn công ty**, lọc khoảng ngày của tháng và trạng thái **Hoàn tất**, bấm **Xuất CSV (mở bằng Excel)**.

**H:** Kế toán mở chi tiết đơn nghỉ phép có nút duyệt không?
**Đ:** Không. Trang chi tiết đơn nghỉ phép với Kế toán là chỉ đọc, chỉ có thêm phần **Huỷ đơn đã hoàn tất** khi đơn đủ điều kiện.

**H:** Tuần này công ty có bao nhiêu người nghỉ phép, bao nhiêu đơn?
**Đ:** Vào **Tổng quan**, chọn kiểu xem **Tuần** và trạng thái nghỉ phép cần xem; báo cáo hiển thị số đơn, số người toàn công ty. Bấm vào số liệu để xem danh sách.

**H:** Hôm nay ai nghỉ trong công ty?
**Đ:** **Tổng quan** chọn kiểu xem **Ngày**, hoặc **Nghỉ phép → Toàn bộ đơn công ty** lọc ngày hôm nay.

**H:** Xem số giờ ra ngoài của một nhân viên trong tháng?
**Đ:** **Ra ngoài → Toàn bộ đơn công ty**, lọc nhân viên và khoảng ngày của tháng; xuất CSV để cộng tổng.

**H:** Đơn đi muộn có trong danh sách đối soát không?
**Đ:** Có, trong phần đơn ra ngoài với trạng thái **Đã ghi nhận**.

**H:** Đối chiếu giờ về thực tế với giờ đăng ký ở đâu?
**Đ:** Mở chi tiết đơn ra ngoài đã hoàn tất: xem dòng **Giờ về dùng để tính** cùng nhãn về trễ/sớm và tăng ca (hồ sơ cũ thì so với giờ nộp giấy). Danh sách tổng hợp xem ở Tổng quan, mục **Theo dõi đơn ra ngoài**.

**H:** Kế toán có xem danh bạ toàn công ty không?
**Đ:** Có. Danh bạ nhân sự của Kế toán hiển thị toàn công ty.

## Kế toán – Xác nhận nhân viên đã về

**H:** Xác nhận nhân viên đã về ở đâu?
**Đ:** Vào **Ra ngoài → Xác nhận đã về**, chọn đơn và xác nhận; có thể thêm ghi chú.

**H:** Đơn nào cần Kế toán xác nhận đã về?
**Đ:** Chỉ đơn **ra ngoài** đã được duyệt và Bảo vệ/Admin đã xác nhận giờ ra. Đơn về sớm và khai báo đi muộn không qua Kế toán.

**H:** Đơn về sớm có cần Kế toán xác nhận không?
**Đ:** Không. Đơn về sớm tự hoàn tất khi Bảo vệ xác nhận rời công ty.

**H:** Ứng dụng báo "Chỉ đơn ra ngoài cần Kế toán xác nhận khi nhân viên quay lại"?
**Đ:** Bạn đang thao tác với đơn về sớm hoặc đi muộn; các loại này không cần xác nhận đã về.

**H:** Ứng dụng báo "Bảo vệ cần xác nhận thời điểm ra ngoài trước khi xác nhận nhân viên đã về"?
**Đ:** Nhân viên chưa được Bảo vệ ghi nhận giờ ra. Chờ Bảo vệ/Admin xác nhận trước.

**H:** Ứng dụng báo "Đơn này không còn chờ xác nhận đã quay lại"?
**Đ:** Đơn đã được người khác (Admin hoặc Kế toán khác) xác nhận. Tải lại trang.

**H:** Khi nào tôi nhận thông báo cần xác nhận đã về?
**Đ:** Sau khi Bảo vệ/Admin xác nhận giờ ra của một đơn ra ngoài.

**H:** Đơn chờ xác nhận đã về lâu quá thì sao?
**Đ:** Đơn chờ quá 24 giờ được hệ thống nhắc lại theo lịch.

**H:** Con số cạnh "Xác nhận đã về" là gì?
**Đ:** Số đơn ra ngoài đang chờ xác nhận nhân viên quay lại.

**H:** Ghi chú khi xác nhận đã về có bắt buộc không?
**Đ:** Không, tuỳ chọn; tối đa 1000 ký tự.

**H:** Xác nhận đã về xong đơn chuyển sang gì?
**Đ:** **Hoàn tất**. Không cần nộp giấy.

**H:** Kế toán tự xác nhận đã về cho đơn của mình được không?
**Đ:** Không. Ứng dụng báo "Không thể tự xác nhận đơn của mình". Admin hoặc Kế toán khác xác nhận; nếu bạn là Kế toán duy nhất đang hoạt động, người đã duyệt đơn (Quản lý/Giám đốc) xác nhận thay.

**H:** Công ty chỉ có một Kế toán, đơn ra ngoài của Kế toán ai xác nhận về?
**Đ:** Quản lý hoặc Giám đốc đã duyệt đơn đó xác nhận thay; Admin cũng xác nhận được.

**H:** Nhân viên quên báo đã về?
**Đ:** Nhắc nhân viên tải ảnh Timemark ngay khi về (đơn tự hoàn tất). Nếu Kế toán xác nhận thay, nhập **Giờ về thực tế** và ghi lý do (bắt buộc khi lệch giờ bấm quá 5 phút).

**H:** Xác nhận nhầm đã về thì sửa thế nào?
**Đ:** Không có nút hoàn tác. Nếu đơn không còn đúng thực tế, dùng **Huỷ đơn đã hoàn tất** kèm lý do, hoặc báo Admin.

## Kế toán – Giờ về, về muộn và tăng ca

**H:** Xác nhận về muộn (ví dụ sáng hôm sau) thì giờ về có bị sai không?
**Đ:** Khi xác nhận, nhập **Giờ về thực tế**. Bỏ trống thì lấy giờ bấm. Nếu giờ nhập lệch giờ bấm quá 5 phút thì bắt buộc ghi lý do; lý do và giờ đã nhập được lưu vào lịch sử đơn. Giờ về không được sớm hơn giờ Bảo vệ xác nhận ra hoặc muộn hơn hiện tại.

**H:** Sau 18:00 tôi vẫn xác nhận về được không?
**Đ:** Được, như bình thường.

**H:** Khi nào đơn bị tính về muộn?
**Đ:** Khi giờ về sau giờ kết thúc đăng ký và không muộn hơn 18:00. Về sau 18:00 thì chỉ ghi trong đơn, không tính vào thống kê về muộn.

**H:** Tăng ca được tính thế nào?
**Đ:** Chỉ với đơn ra ngoài: từ 18:00 (hoặc từ giờ ra nếu ra sau 18:00) đến giờ về, tối đa theo mức của từng người (thường 1 giờ; lái xe, tạp vụ, bảo vệ 3 giờ). Xem tổng ở ô **tăng ca** trên Tổng quan và cột **Tăng ca sau 18:00 (phút)** khi xuất CSV.

**H:** Đơn tải ảnh Timemark lấy giờ về nào?
**Đ:** Giờ chụp ảnh nếu hợp lệ: lấy từ EXIF; ảnh mất EXIF (qua Zalo, Timemark lưu lại ảnh...) thì hệ thống tự đọc giờ Timemark in trên ảnh. Không đọc được thì lấy giờ tải. Trang chi tiết đơn ghi rõ giờ chụp lấy từ EXIF hay từ giờ in trên ảnh. Đơn không có giờ chụp hoặc lệch giờ tải quá 30 phút được đánh dấu **cần xem lại giờ** để bạn đối chiếu ảnh.

## Kế toán – Huỷ đơn đã hoàn tất

**H:** Kế toán huỷ đơn đã hoàn tất thế nào?
**Đ:** Mở chi tiết đơn, ở phần **Huỷ đơn đã hoàn tất** bấm **Huỷ đơn**, nhập lý do (ít nhất 5 ký tự) rồi **Xác nhận huỷ đơn**.

**H:** Khi nào cần huỷ đơn đã hoàn tất?
**Đ:** Khi đơn không còn đúng thực tế, ví dụ đã xin nghỉ nhưng vẫn đi làm, hoặc xin ra ngoài nhưng không đi.

**H:** Huỷ được những đơn nào?
**Đ:** Đơn nghỉ phép **Hoàn tất** hoặc **Chờ nộp giấy đã ký**; đơn ra ngoài, đi muộn, về sớm **Hoàn tất**.

**H:** Không huỷ được những đơn nào?
**Đ:** Đơn của chính mình, đơn chưa hoàn tất (đang chờ duyệt/chờ xác nhận) và đơn đã từ chối.

**H:** Lý do huỷ cần bao nhiêu ký tự?
**Đ:** Ít nhất 5 ký tự, tối đa 1000 ký tự.

**H:** Huỷ xong đơn thành gì?
**Đ:** Trạng thái **Đã huỷ**; vẫn xem được, không tính vào ngày phép, lịch vắng và thống kê. Ngày phép đã dùng được trả lại.

**H:** Người nộp đơn có biết đơn bị huỷ không?
**Đ:** Có. Họ nhận thông báo kèm lý do; trang chi tiết và lịch sử ghi rõ ai huỷ, lúc nào, lý do.

**H:** Huỷ nhầm có khôi phục được không?
**Đ:** Không hoàn tác được trên giao diện. Nhân viên cần tạo đơn mới (có thể cần Giám đốc mở ngoại lệ nếu chưa đủ 3 ngày báo trước).

**H:** Ứng dụng báo "Chỉ Kế toán mới có quyền huỷ đơn đã hoàn tất"?
**Đ:** Tài khoản đang dùng không phải Kế toán. Chỉ vai trò Kế toán có chức năng này.

**H:** Đơn đang chờ duyệt Kế toán có huỷ được không?
**Đ:** Không. Đơn chờ duyệt chỉ chủ đơn tự huỷ (bị xoá vĩnh viễn), hoặc người duyệt từ chối.

**H:** Huỷ đơn hoàn tất khác chủ đơn tự huỷ thế nào?
**Đ:** Chủ đơn tự huỷ đơn chờ duyệt thì đơn bị xoá vĩnh viễn. Kế toán huỷ đơn hoàn tất thì đơn vẫn còn với trạng thái **Đã huỷ** và có lịch sử.

**H:** Xem các đơn đã bị huỷ ở đâu?
**Đ:** Lọc trạng thái **Đã hủy** trong **Toàn bộ đơn công ty** hoặc báo cáo Tổng quan.

## Kế toán – Báo cáo trên Tổng quan

**H:** Tổng quan của Kế toán có gì?
**Đ:** Báo cáo toàn công ty theo kỳ, danh sách đơn chờ xác nhận đã về, số liệu cá nhân và thông báo đơn chờ xác nhận.

**H:** Đổi kỳ báo cáo thế nào?
**Đ:** Chọn **Ngày**, **Tuần**, **Tháng**, **Năm** hoặc **Từ ngày – đến ngày**; lọc trạng thái nghỉ phép và ra ngoài riêng.

**H:** Báo cáo có tính đơn đã huỷ không?
**Đ:** Không, trừ khi lọc riêng trạng thái **Đã hủy**.

**H:** Tổng ngày nghỉ toàn công ty tháng này?
**Đ:** **Tổng quan** chọn kiểu xem **Tháng**, trạng thái **Hoàn tất**; bấm số liệu để xem chi tiết hoặc xuất CSV từ danh sách đơn.

## Kế toán – Đơn của chính Kế toán

**H:** Kế toán có tạo đơn nghỉ phép không?
**Đ:** Có, như nhân viên. Cần được gán quản lý trực tiếp.

**H:** Đơn của Kế toán ai duyệt?
**Đ:** Quản lý trực tiếp được gán; đơn trên 1 ngày hoặc vượt 1 ngày/tháng cần thêm Giám đốc.

**H:** Kế toán có huỷ được đơn hoàn tất của chính mình không?
**Đ:** Không. Cần một Kế toán khác huỷ; Admin và các vai trò khác không có chức năng huỷ đơn đã hoàn tất.

## Kế toán – Bảng công

**H:** Bảng công đồng bộ từ Google Sheet thế nào?
**Đ:** Mỗi ngày vào giờ đã đặt, ứng dụng tự đọc sheet của tháng này (ví dụ "Tháng 11.2026") và cho nhân viên xem dạng **Tạm tính**. Tháng trước chưa chốt cũng được cập nhật tiếp. Muốn cập nhật ngay thì vào **Bảng công → Quản lý bảng công**, bấm **Đồng bộ ngay**.

**H:** Chốt công cuối tháng thế nào?
**Đ:** Bấm **Đồng bộ ngay**, xem các điểm cần kiểm tra rồi bấm **Chốt công**. Từ đó tháng này là chính thức, sửa trên Google Sheet không làm đổi nữa.

**H:** Đồng bộ bảng công bị lỗi thì sao?
**Đ:** Nhân viên vẫn xem được bản gần nhất và Kế toán nhận thông báo kèm lý do. Hay gặp: thiếu sheet của tháng, sai cột ngày hoặc hàng thứ. Sửa trên Google Sheet rồi bấm **Đồng bộ ngay**.

**H:** Tải bảng công lên ứng dụng bằng tay thế nào?
**Đ:** **Bảng công → Quản lý bảng công → Tải file bằng tay**: chọn tháng, chọn file Excel (.xlsx, tối đa 5MB), bấm **Tải lên**. File cần có sheet tên theo tháng, ví dụ "Tháng 11.2026". Kiểm tra bản nháp rồi bấm **Chốt công**.

**H:** Nhân viên thấy bảng công khi nào?
**Đ:** Bản đồng bộ hằng ngày thì thấy ngay, dạng **Tạm tính**. File tải tay thì chỉ thấy sau khi bấm **Chốt công**; nhân viên và Giám đốc chưa xem được bản nháp.

**H:** Bảng công đã chốt bị sai thì sửa thế nào?
**Đ:** Sửa trong file Excel, tải lại đúng tháng đó rồi bấm **Chốt công**; bản mới thay bản cũ. Muốn ẩn ngay thì bấm **Gỡ**.

**H:** Vì sao có người "Chưa gắn tài khoản" trong bảng công?
**Đ:** Ứng dụng gắn theo mã nhân viên và so lại tên. Thiếu mã, trùng mã, mã chưa có tài khoản hoặc tên khác thì không gắn, để không ai thấy công của người khác. Sửa mã rồi đồng bộ hoặc tải lại file.

**H:** Bảng công lệch với đơn nghỉ phép nghĩa là gì?
**Đ:** File ghi nghỉ phép mà không có đơn đã duyệt, ghi không phép mà có đơn, hoặc có đơn nghỉ cả ngày mà vẫn đủ công. Đây chỉ là cảnh báo, ứng dụng không tự sửa số liệu.

**H:** Xem bảng công toàn công ty ở đâu?
**Đ:** **Bảng công → Bảng công công ty**, chọn tháng, tìm theo tên, mã nhân viên hoặc bộ phận. Giám đốc cũng xem được mục này. File chưa có số tổng thì bảng hiện giờ vào/ra từng ngày; số công hiện sau khi điền các cột tổng (Ngày công, Ca ngày, TCN…) cho từ nửa số người trở lên và đồng bộ lại.
