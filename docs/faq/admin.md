# FAQ Admin

Câu hỏi thường gặp riêng của Admin (Quản trị hệ thống, vai trò ADMIN). Admin xem toàn công ty, duyệt mọi đơn đang chờ, xác nhận ra/về, quản trị nhân sự, phòng ban, team, hạn mức nghỉ và ngày lễ. Admin cũng tạo đơn cá nhân như nhân viên (xem docs/faq/staff.md).

## Admin – Quyền và phạm vi

**H:** Admin được làm những gì?
**Đ:** Xem toàn công ty; duyệt/từ chối mọi đơn đang chờ (trừ đơn của mình); xác nhận giờ ra và đã về; quản trị nhân sự, phòng ban, team, hạn mức nghỉ phép; quản lý ngày lễ; tạo đơn cá nhân.

**H:** Menu của Admin có gì?
**Đ:** Tổng quan; phần **Cần xử lý** (Duyệt đơn nghỉ phép, Duyệt đơn ra ngoài, Xác nhận bắt đầu ra, Xác nhận đã về); phần **Đơn từ**: Nghỉ phép, Ra ngoài; phần **Công ty**: Báo cáo, Danh bạ nhân sự, nhóm **Bảng công**, nhóm **Quản trị** (Quản trị nhân sự, Quản lý ngày lễ, Nhắc đơn chờ, Đánh giá hành vi, Số liệu sử dụng, Giám sát trợ lý AI). Bấm tên nhóm để mở các mục bên trong. **Hồ sơ tài khoản** ở chân menu, cạnh tên bạn.

**H:** Admin có mở ngoại lệ báo trước không?
**Đ:** Không. Chỉ Giám đốc mở ngoại lệ báo trước.

**H:** Admin có huỷ đơn đã hoàn tất không?
**Đ:** Không. Chỉ Kế toán có chức năng huỷ đơn đã hoàn tất.

**H:** Ai được có vai trò Admin?
**Đ:** Chỉ tài khoản quản trị hệ thống được chỉ định. Ứng dụng báo "Chỉ tài khoản quản trị hệ thống được chỉ định mới có vai trò ADMIN" nếu cấp cho người khác.

## Admin – Duyệt và xác nhận đơn

**H:** Admin duyệt đơn nghỉ phép thế nào?
**Đ:** **Cần xử lý → Duyệt đơn nghỉ phép**, mở đơn và phê duyệt hoặc từ chối. Admin duyệt trực tiếp, bỏ qua cấp duyệt thông thường; đơn có chữ ký điện tử chuyển **Đã hoàn tất**.

**H:** Admin duyệt được đơn ở trạng thái nào?
**Đ:** Đơn **Chờ duyệt** và **Chờ Giám đốc duyệt**.

**H:** Admin có tự duyệt đơn của mình không?
**Đ:** Không. Đơn của Admin do quản lý trực tiếp được gán duyệt theo quy trình.

**H:** Admin duyệt đơn ra ngoài ở đâu?
**Đ:** **Cần xử lý → Duyệt đơn ra ngoài**; Admin duyệt/từ chối mọi đơn đang chờ trừ đơn của mình.

**H:** Admin xác nhận giờ ra ở đâu?
**Đ:** **Cần xử lý → Xác nhận bắt đầu ra**, xử lý đơn của người khác như Bảo vệ.

**H:** Admin xác nhận đã về ở đâu?
**Đ:** **Cần xử lý → Xác nhận đã về** (hoặc tab **Xác nhận về** ở đầu mỗi trang duyệt); xử lý mọi đơn ra ngoài Bảo vệ đã xác nhận ra. Xác nhận muộn thì bấm **Về vào giờ khác hoặc thêm ghi chú** dưới nút xác nhận, nhập **Giờ về thực tế** (lệch giờ bấm quá 5 phút phải ghi lý do).

**H:** Admin có tự xác nhận ra/về cho đơn của mình không?
**Đ:** Không.

**H:** Bật, tắt hoặc đổi giờ ứng dụng tự nhắc đơn chờ ở đâu?
**Đ:** **Quản trị → Nhắc đơn chờ**: đánh dấu hoặc bỏ dấu **Tự nhắc đơn chờ quá 24 giờ mỗi ngày**, chọn **Giờ nhắc** (00:00 tới 17:00) rồi bấm **Lưu cài đặt**. Có hiệu lực ngay. Mỗi đơn chỉ nhắc một lần mỗi ngày; hôm nay đã nhắc rồi thì giờ mới áp dụng từ ngày mai. Chỉ Admin sửa được.

## Admin – Quản trị nhân viên

**H:** Quản trị nhân sự ở đâu?
**Đ:** **Quản trị → Quản trị nhân sự** trong menu, gồm ba phần: **Nhân viên**, **Phòng ban & team**, **Hạn mức nghỉ phép**.

**H:** Tạo tài khoản nhân viên mới thế nào?
**Đ:** Trong **Quản trị nhân sự → Nhân viên**, tạo hồ sơ: họ tên, email, tên đăng nhập, mã nhân viên, vai trò, chức vụ, phòng ban, team, quản lý trực tiếp, trạng thái và mật khẩu khởi tạo (ít nhất 6 ký tự).

**H:** Mật khẩu khởi tạo yêu cầu gì?
**Đ:** Từ 6 ký tự trở lên, tối đa 72 byte.

**H:** Ứng dụng báo "Tên tài khoản đăng nhập đã được sử dụng"?
**Đ:** Tên đăng nhập trùng với tài khoản khác. Chọn tên khác.

**H:** Các vai trò có thể chọn khi tạo nhân viên?
**Đ:** Nhân viên, Trưởng nhóm, Trưởng phòng (Quản lý), Kế toán, Bảo vệ, Quản trị hệ thống (chỉ tài khoản được chỉ định). Giám đốc không cấp từ trang này.

**H:** Cấp vai trò Giám đốc được không?
**Đ:** Không. Ứng dụng báo "Không thể cấp vai trò Giám đốc từ trang quản trị nhân sự".

**H:** Đổi vai trò của Giám đốc sang vai trò khác được không?
**Đ:** Không. Ứng dụng báo "Không thể đổi vai trò Giám đốc từ trang quản trị nhân sự".

**H:** Trạng thái nhân sự có những loại nào?
**Đ:** **Đang làm việc**, **Tạm khóa**, **Nghỉ việc**. Chỉ Đang làm việc mới đăng nhập và tạo đơn được.

**H:** Khoá tài khoản nhân viên thế nào?
**Đ:** Sửa hồ sơ, chuyển trạng thái sang **Tạm khóa** (hoặc **Nghỉ việc**). Phiên đăng nhập của người đó bị đăng xuất ngay.

**H:** Nhân viên nghỉ việc thì làm gì?
**Đ:** Chuyển trạng thái **Nghỉ việc**. Người đó không đăng nhập được; dữ liệu đơn cũ vẫn giữ. Nhớ đổi quản lý trực tiếp cho những người đang do họ duyệt.

**H:** Đặt lại mật khẩu cho nhân viên quên mật khẩu?
**Đ:** Sửa hồ sơ nhân viên, nhập mật khẩu mới (ít nhất 6 ký tự) rồi lưu. Phiên đăng nhập cũ của họ bị đăng xuất; báo họ đăng nhập và tự đổi lại trong Hồ sơ tài khoản (tài khoản chỉ có vai trò Kế toán không có trang này).

**H:** Admin đổi mật khẩu của chính mình ở trang quản trị được không?
**Đ:** Không. Ứng dụng báo "Hãy đổi mật khẩu của chính bạn trong trang Hồ sơ tài khoản".

**H:** Gán quản lý trực tiếp ở đâu?
**Đ:** Trong hồ sơ nhân viên, ô **quản lý trực tiếp**. Người này quyết định ai duyệt đơn của nhân viên.

**H:** Nhân viên chưa có quản lý trực tiếp thì sao?
**Đ:** Không tạo được đơn nghỉ phép/ra ngoài (khai báo đi muộn vẫn gửi được). Gán quản lý trực tiếp để mở khoá.

**H:** Ứng dụng báo "Nhân viên không thể là quản lý trực tiếp của chính mình"?
**Đ:** Bạn chọn chính người đó làm quản lý trực tiếp. Chọn người khác.

**H:** Ứng dụng báo "Quản lý trực tiếp không tồn tại hoặc đã bị khóa"?
**Đ:** Người được chọn đã bị khoá hoặc nghỉ việc. Chọn quản lý đang hoạt động.

**H:** Nên gán ai làm quản lý trực tiếp?
**Đ:** Người có quyền duyệt: Quản lý (Trưởng phòng) hoặc Giám đốc. Trưởng nhóm không có quyền duyệt nên không nên gán.

**H:** Đổi quản lý trực tiếp thì đơn đang chờ thế nào?
**Đ:** Đơn đang chờ chuyển sang người duyệt mới (quyền duyệt kiểm tra theo quản lý trực tiếp hiện tại).

**H:** Ứng dụng báo "Team đã chọn không thuộc phòng ban này"?
**Đ:** Team phải thuộc phòng ban đã chọn. Chọn lại phòng ban hoặc team cho khớp.

**H:** Xoá nhân viên được không?
**Đ:** Chỉ xoá được nhân viên chưa phát sinh dữ liệu (chưa có đơn, lịch sử duyệt, hạn mức, dữ liệu chấm công theo giờ, chưa là quản lý của ai). Người đã có dữ liệu thì chuyển trạng thái **Nghỉ việc**.

**H:** Admin tự khoá, tự xoá hoặc tự đổi vai trò mình được không?
**Đ:** Không. Ứng dụng chặn tự khoá, tự xoá và tự đổi vai trò tài khoản đang đăng nhập.

**H:** Đổi email tài khoản quản trị hệ thống được không?
**Đ:** Không. Ứng dụng báo "Không thể đổi email tài khoản quản trị hệ thống".

**H:** Tìm nhân viên trong trang quản trị?
**Đ:** Ô tìm kiếm theo tên, email, mã nhân viên và bộ lọc; bấm **Xóa bộ lọc** để bỏ.

**H:** Nhân viên đăng nhập báo sai mật khẩu dù nhập đúng?
**Đ:** Kiểm tra tên đăng nhập/email và trạng thái tài khoản; nếu cần, đặt lại mật khẩu cho họ.

**H:** Cài mức tăng ca tối đa cho nhân viên ở đâu?
**Đ:** Trong form nhân viên, ô **Tăng ca tối đa (sau 18:00)**: 1 giờ (nhân viên thường), 3 giờ (lái xe, tạp vụ, bảo vệ) hoặc không tính tăng ca.

## Admin – Phòng ban và team

**H:** Thêm phòng ban thế nào?
**Đ:** **Quản trị nhân sự → Phòng ban & team**, nhập tên phòng ban (2–255 ký tự) rồi thêm.

**H:** Ứng dụng báo "Tên phòng ban đã tồn tại"?
**Đ:** Đã có phòng ban cùng tên. Đặt tên khác.

**H:** Thêm team thế nào?
**Đ:** Trong **Phòng ban & team**, nhập tên team và chọn phòng ban chứa team.

**H:** Đổi tên phòng ban/team?
**Đ:** Sửa trực tiếp trong **Phòng ban & team** rồi lưu.

**H:** Xoá phòng ban được không?
**Đ:** Chỉ khi không còn nhân sự hay team bên trong. Ứng dụng báo "Chuyển nhân sự và team ra khỏi phòng ban trước khi xóa".

**H:** Xoá team được không?
**Đ:** Chỉ khi không còn nhân sự trong team. Ứng dụng báo "Chuyển nhân sự ra khỏi team trước khi xóa".

**H:** Chuyển nhân viên sang phòng/team khác?
**Đ:** Sửa hồ sơ nhân viên, đổi phòng ban/team. Phạm vi xem của Quản lý/Trưởng nhóm cập nhật theo phòng/team mới.

## Admin – Hạn mức nghỉ phép

**H:** Đặt số ngày phép năm cho nhân viên ở đâu?
**Đ:** **Quản trị nhân sự → Hạn mức nghỉ phép**: chọn nhân viên, năm và số ngày phép.

**H:** Hạn mức dùng để làm gì?
**Đ:** Ứng dụng kiểm tra hạn mức khi nhân viên tạo hoặc sửa đơn; đơn vượt số ngày còn khả dụng không gửi được.

**H:** Nhân viên báo "Số ngày còn khả dụng ... Đơn này cần ... ngày"?
**Đ:** Hạn mức năm đó không đủ. Kiểm tra và cập nhật hạn mức nếu chưa đúng.

**H:** Đầu năm mới cần làm gì với hạn mức?
**Đ:** Đặt hạn mức cho từng nhân viên của năm mới; ứng dụng không tự cộng dồn phép năm cũ.

**H:** Ứng dụng báo "Thông tin hạn mức nghỉ phép không hợp lệ"?
**Đ:** Năm hoặc số ngày nhập sai định dạng. Nhập lại.

## Admin – Quản lý ngày lễ

**H:** Thêm ngày lễ thế nào?
**Đ:** Vào **Quản lý ngày lễ**, nhập **Tên ngày lễ** (ít nhất 2 ký tự), **Từ ngày**, **Đến ngày** rồi lưu.

**H:** Sửa hoặc xoá ngày lễ?
**Đ:** Trong danh sách **Quản lý ngày lễ**, chọn sửa hoặc xoá ngày lễ tương ứng.

**H:** Ngày lễ ảnh hưởng gì?
**Đ:** Ngày lễ đang hoạt động không bị trừ vào ngày phép khi nhân viên tạo đơn.

**H:** Ứng dụng báo "Ngày kết thúc không được nhỏ hơn ngày bắt đầu"?
**Đ:** Đến ngày sớm hơn Từ ngày. Chọn lại.

**H:** Thêm ngày lễ có tính lại đơn đã gửi không?
**Đ:** Ngày lễ áp dụng khi tạo hoặc sửa đơn. Đơn đã gửi trước đó cần nhân viên sửa (nếu còn chờ) để tính lại.

**H:** Ai được quản lý ngày lễ?
**Đ:** Chỉ Admin.

## Admin – Báo cáo và dữ liệu toàn công ty

**H:** Ô "về muộn" và "tăng ca" trên Tổng quan tính thế nào?
**Đ:** Về muộn: đơn ra ngoài về sau giờ đăng ký và không muộn hơn 18:00. Tăng ca: thời gian ở ngoài sau 18:00, tối đa theo mức của từng nhân viên (1 giờ; lái xe, tạp vụ, bảo vệ 3 giờ). Bấm vào ô để xem danh sách đơn.

**H:** Tuần này công ty có bao nhiêu người nghỉ phép, bao nhiêu đơn?
**Đ:** **Tổng quan** chọn kiểu xem **Tuần**, lọc trạng thái nghỉ phép; bấm số liệu để xem chi tiết.

**H:** Xuất dữ liệu đơn toàn công ty?
**Đ:** **Toàn bộ đơn công ty** (Nghỉ phép hoặc Ra ngoài), lọc rồi bấm **Xuất CSV (mở bằng Excel)**.

**H:** Xem lịch sử thay đổi hồ sơ nhân viên?
**Đ:** Ứng dụng có ghi nhật ký thay đổi nhân sự ở máy chủ; chưa có màn hình xem trên giao diện.

## Admin – Đơn của chính Admin

**H:** Admin có tạo đơn được không?
**Đ:** Có, như nhân viên. Đơn của Admin cần được gán quản lý trực tiếp và do người khác duyệt.

## Admin – Bảng công

**H:** Ai xem được phần Bảng công?
**Đ:** Chỉ Admin. Các vai trò khác không thấy mục này trong menu và mở link cũng không vào được.

**H:** Xem bảng lương ở đâu, tính thế nào?
**Đ:** **Bảng công → Bảng lương**, chọn tháng rồi chọn phòng ban. Chỉ Admin xem được. Phòng ghi **chưa có mức** thì nhập mức lương trước. Ứng dụng tạm tính theo mẫu phiếu lương của Kế toán, lương chính thức vẫn theo Kế toán. Đơn giá giờ = lương cơ bản ÷ số ngày Thứ 2 đến Thứ 7 trong tháng ÷ 8; mặc định tăng ca ngày nhân 1,5, Chủ nhật nhân 2, ngày lễ nhân 3. Cộng thêm chuyên cần, xăng xe, tiền ăn, phụ cấp trách nhiệm theo ngày công; trừ tiền ăn, BHXH 10,5% và công đoàn 2% trên mức lương đóng BHXH.

**H:** Nhập hoặc sửa mức lương của một phòng ở đâu?
**Đ:** **Bảng công → Bảng lương**, chọn phòng ban, mở khung **Mức lương chung**, nhập số rồi bấm **Lưu mức lương**. Mức này dùng chung cho cả phòng, tính từ tháng chọn ở ô **Áp dụng từ tháng**. Người chưa có tài khoản hoặc phòng ban thì không nằm trong bảng lương nào. Các khoản phát sinh như thưởng, phạt, truy thu BHYT chưa có trong ứng dụng.

**H:** Đặt mức lương theo chức vụ thế nào?
**Đ:** **Bảng công → Bảng lương**, chọn phòng ban, bấm tên chức vụ ở hàng nút thứ hai, nhập ở khung **Mức lương của chức vụ** rồi bấm **Lưu mức chức vụ**. Ô bỏ trống thì theo mức chung của phòng. Mỗi khoản lấy theo thứ tự: mức riêng của người, mức của chức vụ, mức chung của phòng. Chức vụ lấy từ hồ sơ ở **Quản trị nhân sự** và là chức vụ hiện tại: đổi chức vụ thì các tháng cũ của người đó cũng tính theo mức của chức vụ mới, muốn giữ thì đặt mức riêng cho họ trước.

**H:** Đặt mức lương riêng cho một người thế nào?
**Đ:** **Bảng công → Bảng lương**, chọn phòng ban, tìm người đó, mở **Mức lương riêng** ở cuối phiếu, nhập rồi bấm **Lưu mức riêng**. Ô bỏ trống thì theo mức của chức vụ, rồi tới mức chung của phòng. Xóa hết các ô rồi lưu là bỏ mức riêng từ tháng đã chọn.

**H:** Sửa hệ số tăng ca, Chủ nhật, ngày lễ, BHXH ở đâu?
**Đ:** **Bảng công → Bảng lương**, chọn phòng ban, mở khung **Hệ số tính lương**, sửa rồi bấm **Lưu hệ số**. Mỗi phòng một bộ hệ số, tính từ tháng chọn ở ô **Áp dụng từ tháng**. Tiền chuyên cần sửa ở đây chỉ đổi Bảng lương, trang Bảng công công ty vẫn ghi 500.000 đ.

**H:** Tăng lương từ một tháng mà giữ nguyên các tháng trước thế nào?
**Đ:** Nhập mức mới, chọn **Áp dụng từ tháng** là tháng bắt đầu tăng rồi lưu. Các tháng trước vẫn theo mức cũ. Chọn trước được tới 3 tháng sau. Chỉ chọn **Từ đầu** khi muốn sửa cả các tháng cũ. Danh sách **Các bản đã lưu** ở dưới form ghi mỗi mức áp dụng cho khoảng tháng nào; nhập nhầm thì bấm **Xóa**, các tháng đó theo lại bản liền trước.

**H:** Bảng công công ty khác Dữ liệu chấm công thế nào?
**Đ:** **Bảng công công ty** là số công (ngày công, giờ ca, tăng ca): lấy số Kế toán đã tổng hợp, tháng nào chưa có thì ứng dụng tính từ giờ chấm và ghi rõ **Tính từ giờ chấm**. **Dữ liệu chấm công** là giờ vào/ra từng ngày. File Google ghi số công đè lên giờ vào/ra, nên mỗi lần đồng bộ ứng dụng giữ riêng giờ vào/ra; tháng nào có cả hai thì bấm vào tên trong Bảng công công ty để đối chiếu. Trước khi Kế toán đổi sang số công, nên bấm **Đồng bộ ngay** để giữ giờ của những ngày cuối. Tháng cũ đã mất giờ vào/ra thì tải tay file phiên bản cũ còn giờ, ứng dụng tự giữ lại.

**H:** Xem bảng công từng ngày theo dạng bảng của Kế toán ở đâu?
**Đ:** **Bảng công công ty**, chọn tháng rồi bấm **Từng ngày** (hoặc **Dữ liệu chấm công → Bảng công tạm tính** nếu chỉ muốn số tính từ giờ chấm). Mỗi người có các dòng Ca ngày, Tăng ca ngày, Ca đêm, Tăng ca đêm, Tiền ăn và các cột tổng như Google Sheet. Ô "?" là ngày cần xem, chưa cộng công. Dòng Tiền ăn để trống vì ứng dụng chưa có dữ liệu tiền ăn.

**H:** Công tạm tính từ giờ chấm được tính thế nào?
**Đ:** Xem ở **Dữ liệu chấm công**, bấm vào tên để xem từng ngày. Đây là số ứng dụng tự tính để đối chiếu, số công chính thức vẫn theo Kế toán.
- **Nhân viên:** sáng 07:30–11:40 và chiều 13:15–18:00, có mặt trọn buổi được 4 giờ. Tăng ca sau 18:00, tính từng nửa giờ, tối đa 1 giờ mỗi ngày.
- **Lái xe:** chấm vào chậm nhất 06:00 thì được tính buổi sáng; nghỉ sáng thì chấm vào chậm nhất 17:00 để được tính buổi chiều. Mỗi buổi đủ 4 giờ, có làm buổi chiều thì thêm 3 giờ tăng ca.
- **Bảo vệ, tạp vụ:** 07:30–17:00 là 8 giờ nhưng phải chấm vào chậm nhất 06:30, mỗi 30 phút trễ trừ 0,5 giờ công, không trừ tăng ca. Làm từ sáng tới 19:00 là 3 giờ tăng ca. Tăng ca tính từng giờ, tối đa 3 giờ mỗi ngày.
- **Chấm công theo giờ (Bảo vệ, Lễ tân, phòng quản lý):** thiếu một giờ chấm thì trừ 1 giờ công, không trừ tăng ca. Phần đi muộn, về sớm, ra ngoài đã bị trừ thì không trừ thêm lần nữa. Trước ngày người đó bắt đầu chấm trên ứng dụng thì lấy cột **Số tiếng bị trừ** ở Google Sheet, ghép theo họ tên. Bấm vào tên ở **Dữ liệu chấm công** để xem ngày nào bị trừ.

Chủ nhật không thuộc lịch làm việc: giờ làm hôm đó là tăng ca riêng của Chủ nhật, cộng ở cột **CN, lễ**, tối đa 8 giờ, không có thêm tăng ca buổi tối. Nhân viên, bảo vệ, tạp vụ đi muộn, về sớm thì cứ mỗi nửa giờ thiếu, kể cả phần lẻ, trừ nửa giờ công: nhân viên về lúc 17:30 còn 7,5 giờ, về lúc 17:00 còn 7 giờ. Có đơn ra ngoài **việc công** đã duyệt thì khung giờ trong đơn không bị trừ công, kể cả khi thiếu giờ chấm vì đi thẳng từ nhà hoặc không quay về; đi muộn, về sớm dù có đơn vẫn trừ. Ra ngoài **việc riêng**, kể cả giữa giờ rồi quay lại, thì trừ theo giờ ra và giờ về đã xác nhận (chưa có thì theo đơn). **Ngày cần xem** là ngày thiếu giờ vào hoặc giờ ra mà không có đơn việc công, làm ca qua đêm hoặc giờ chấm không đủ điều kiện tính buổi nào: ứng dụng không đoán, chưa cộng vào công.

**H:** Xem ai được tiền chuyên cần ở đâu?
**Đ:** **Bảng công công ty**, chọn tháng rồi lọc **Chuyên cần → Có**. Cả tháng nghỉ không quá 8 giờ thì được 500.000 đ. Cột **Giờ nghỉ** là số giờ còn thiếu so với 8 giờ của mỗi ngày Thứ 2 đến Thứ 7: tính cả nghỉ có phép, không phép, đi muộn, về sớm, ngày trống và nghỉ hẳn; không tính ngày lễ, tăng ca không bù giờ nghỉ.

**H:** Bảng công đồng bộ từ Google Sheet thế nào?
**Đ:** Mỗi ngày vào giờ đã đặt, ứng dụng tự đọc cả file. Mọi sheet tên theo tháng (ví dụ "Tháng 11.2026") thành bảng công; tháng đã chốt thì giữ nguyên. Cần ngay thì vào **Bảng công → Quản lý bảng công**, bấm **Đồng bộ ngay**. Lỗi thì ứng dụng giữ bản gần nhất và báo cho Admin.

**H:** Bật chấm công theo giờ trên ứng dụng cho nhân viên thế nào?
**Đ:** **Bảng công → Chấm theo giờ → Danh sách áp dụng**. Chọn ngày bắt đầu rồi bấm **Thêm những người trong Google Sheet**, hoặc thêm từng người. Mỗi người có giờ chấm theo mẫu của nhóm, sửa được từng giờ và bật/tắt tự trừ. Phòng quản lý mặc định không tự trừ: bạn xem rồi nhập số giờ trừ.

**H:** Đổi ngày áp dụng chấm công theo giờ thế nào?
**Đ:** **Bảng công → Chấm theo giờ → Danh sách áp dụng**, ở khung **Đổi ngày áp dụng** chọn ngày rồi bấm **Đổi ngày cho … người**. Chọn hôm nay thì nhân viên chụp được ngay. Khung này chỉ đổi cho người chưa bắt đầu chấm. Đổi riêng một người, kể cả người đang chấm, thì bấm **Sửa** ở tên người đó, chọn **Ngày bắt đầu chấm** rồi bấm **Đổi ngày bắt đầu**. Chọn được ngày đã qua hoặc sắp tới; ngày đã qua mà không có ảnh thì tính là thiếu, ai bật tự trừ sẽ bị trừ công. Trước ngày bắt đầu, nhân viên không thấy mục chấm công theo giờ.

**H:** Xem ảnh chấm theo giờ và sửa số giờ bị trừ ở đâu?
**Đ:** **Bảng công → Chấm theo giờ → Theo ngày**, chọn ngày. Bấm vào ô giờ để xem ảnh, nguồn giờ và vị trí. Bấm **Sửa số giờ trừ**, nhập số giờ và lý do rồi bấm **Lưu**; số này thay cho số ứng dụng tính.

**H:** Ảnh chấm công theo giờ được giữ bao lâu?
**Đ:** Ngày chấm đủ và đúng giờ: 6 tháng. Ngày thiếu, chấm muộn, được Admin sửa số giờ trừ hoặc có lần chấm bị xóa: 18 tháng. Hết hạn ứng dụng tự xóa ảnh và không khôi phục được; giờ chấm, vị trí và số giờ trừ vẫn giữ nguyên. Cần giữ lâu hơn vì có khiếu nại thì dùng **Giữ ảnh**.

**H:** Nhân viên khiếu nại công, lương thì giữ ảnh lại thế nào?
**Đ:** **Bảng công → Chấm theo giờ → Giữ ảnh**: chọn nhân viên, nhập lý do rồi bấm **Giữ ảnh**. Ảnh chấm công và ảnh Timemark xác nhận đã về của người đó không tự xóa, kể cả khi hết hạn. Giải quyết xong thì bấm **Thôi giữ**; ảnh đã quá hạn sẽ tự xóa trong lần dọn kế tiếp. Ảnh đã tự xóa trước khi bấm Giữ ảnh thì không lấy lại được. Chỉ Admin làm được.

**H:** Vì sao nhân viên phải bấm "Tôi đồng ý" trước khi chụp ảnh?
**Đ:** Ứng dụng cho nhân viên biết lưu ảnh và vị trí nào, để làm gì, ai xem, giữ bao lâu. Mỗi người bấm một lần, dùng chung cho chấm công theo giờ và ảnh xác nhận đã về. Ai không đồng ý thì không gửi ảnh được: thống nhất với họ cách chấm công khác, còn đơn ra ngoài thì Kế toán hoặc Admin xác nhận đã về.

**H:** Ứng dụng tự xóa những dữ liệu cũ nào?
**Đ:** Mỗi ngày ứng dụng tự xóa: thông báo trong chuông quá 3 tháng, nhật ký trợ lý AI quá 90 ngày, số liệu sử dụng quá 180 ngày, phiên đăng nhập đã hết hạn, ảnh chấm công theo giờ quá 6 tháng (ngày thiếu, muộn, sửa giờ hoặc có lần chấm bị xóa thì 18 tháng), ảnh Timemark xác nhận đã về quá 18 tháng. Ảnh của người đang được **Giữ ảnh** thì không xóa. Đơn, giờ ra, giờ về, lịch sử duyệt và chữ ký không tự xóa.

**H:** Xóa một lần chấm công theo giờ (ảnh thử, chấm nhầm) thế nào?
**Đ:** **Bảng công → Chấm theo giờ → Theo ngày**, chọn ngày, bấm vào ô giờ rồi bấm **Xóa lần chấm** dưới ảnh và xác nhận. Khung giờ đó trở lại chưa chấm nên số giờ trừ có thể thay đổi, và ảnh đó không dùng để chấm lại được. Ảnh vẫn được giữ 18 tháng để đối chiếu: xem ở dòng **Đã xóa, không tính công** của ngày đó. Không khôi phục lần chấm được. Chỉ Admin xóa và xem được ảnh đã xóa.

**H:** Xem sheet chấm công theo tiếng, Bảo vệ, Lễ tân, Dự án, PQL ở đâu?
**Đ:** **Bảng công → Dữ liệu Google Sheet**: chọn sheet, tìm theo tên hoặc ngày. Đây là bản sao mọi sheet trong file, kể cả sheet ẩn và ghi chú trong ô.

**H:** Chốt công cuối tháng thế nào?
**Đ:** Ở **Quản lý bảng công**, bấm **Đồng bộ ngay**, xem các điểm cần kiểm tra rồi bấm **Chốt công**. Từ đó sửa trên Google Sheet không làm đổi tháng này nữa. Cần sửa thì tải file bằng tay đúng tháng đó rồi chốt lại.

**H:** Chức vụ trong ứng dụng khác Bộ phận ở bảng công thì xem ở đâu?
**Đ:** **Quản lý bảng công**, mục **Chức vụ khác Bộ phận**: danh sách gom theo từng cặp khác nhau. Ứng dụng không tự sửa. Bảng công đúng thì mở nhóm, bỏ chọn người không muốn đổi rồi bấm **Đổi … người thành …** để sửa cả nhóm một lượt (vai trò và quyền giữ nguyên); bấm vào tên để sửa riêng một người. Ứng dụng đúng thì sửa Bộ phận trên Google Sheet rồi đồng bộ lại. Khi đồng bộ có người mới bị lệch, Admin nhận thông báo.

**H:** Vì sao có người "Chưa gắn tài khoản" trong bảng công?
**Đ:** Thiếu mã, trùng mã, mã chưa có tài khoản hoặc tên khác với hồ sơ. Sửa mã rồi đồng bộ lại.
