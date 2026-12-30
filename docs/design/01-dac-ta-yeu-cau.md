---
ma_tai_lieu: GYM-TK-01
ten: Đặc tả yêu cầu phần mềm (SRS)
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-01. Đặc tả yêu cầu phần mềm

## 1. Mục tiêu và phạm vi

Hệ thống **GymApp** là ứng dụng web quản lý vận hành cho **một phòng gym** (một chi nhánh), phục vụ nhân viên nội bộ, kèm cổng dành cho hội viên trên điện thoại.

Trong phạm vi:

| Mã | Phân hệ | Mô tả ngắn |
|---|---|---|
| M01 | Hội viên | Hồ sơ hội viên, tra cứu, lịch sử gói/thanh toán/check-in |
| M02 | Gói tập | Danh mục gói thời hạn (MEMBERSHIP) và gói PT theo buổi |
| M03 | Đăng ký gói | Bán gói cho hội viên, giảm giá, gán sale và PT, bảo lưu gói |
| M04 | Thu tiền và công nợ | Phiếu thu nhiều lần, in phiếu thu A5, theo dõi công nợ từng đăng ký |
| M05 | Check-in | Ghi nhận lượt vào, kiểm tra quyền tập, cảnh báo nợ/sắp hết hạn |
| M06 | Lịch lớp và PT | Lịch lớp nhóm, đặt chỗ, điểm danh; lịch PT 1-1, xác nhận buổi |
| M07 | Nhân sự và chấm công | Hồ sơ nhân viên, chấm công theo ngày, đi muộn |
| M08 | Hoa hồng và lương | Hoa hồng sale, hoa hồng PT, bảng lương đơn giản hóa theo kỳ |
| M09 | Báo cáo | Dashboard, doanh thu, công nợ, hội viên, check-in, hoa hồng |
| M10 | Hệ thống | Đăng nhập, phân quyền theo vai trò, bảng tham số, nhật ký thao tác, chatbot tư vấn khách hàng |
| M12 | Cổng hội viên | Khách mới đăng ký trực tuyến; hội viên xem gói, công nợ, lịch; tự đặt lớp; lấy mã QR check-in |

Ngoài phạm vi (nêu trong phần hướng phát triển): ứng dụng di động cài đặt cho hội viên, thanh toán online, nhiều chi nhánh, BHXH bắt buộc và thuế TNCN trong bảng lương, tích hợp máy chấm công/cửa từ, hóa đơn điện tử.

## 2. Tác nhân

| Mã | Tác nhân | Vai trò hệ thống | Mô tả |
|---|---|---|---|
| A1 | Quản lý | ADMIN | Toàn quyền, cấu hình tham số, duyệt bảng lương |
| A2 | Lễ tân | RECEPTIONIST | Tiếp đón, check-in, đăng ký gói, thu tiền, đặt lịch |
| A3 | Huấn luyện viên (PT) | TRAINER | Xem lịch dạy, điểm danh lớp, xác nhận buổi PT, xem hoa hồng của mình |
| A4 | Kế toán | ACCOUNTANT | Thu tiền, công nợ, chấm công, hoa hồng, lương, báo cáo |
| A5 | Nhân viên kinh doanh (Sale) | SALES | Xem khách do mình bán, khách sắp hết hạn để gọi gia hạn, hoa hồng và phiếu lương của mình |
| A6 | Hội viên | Không thuộc bảng User (tài khoản MemberAccount) | Xem gói của mình, tự đặt và hủy lớp, lấy mã QR check-in |

## 3. Yêu cầu chức năng

### M01. Hội viên
- FR-01.1 Thêm, sửa, ngừng hoạt động hội viên. Mã tự sinh `HV0001`. Số điện thoại là duy nhất.
- FR-01.2 Tìm kiếm theo mã, tên, số điện thoại; lọc theo trạng thái gói (đang tập, sắp hết hạn, hết hạn, còn nợ).
- FR-01.3 Trang chi tiết: thông tin cá nhân, các đăng ký gói, phiếu thu, công nợ, lịch sử check-in, buổi PT, lớp đã đặt.

### M02. Gói tập
- FR-02.1 CRUD gói tập. Loại MEMBERSHIP: có `durationDays`. Loại PT: có `sessions` và `durationDays` (thời hạn sử dụng).
- FR-02.2 Gói ngừng bán (`isActive = false`) không xuất hiện khi đăng ký mới nhưng vẫn giữ lịch sử.

### M03. Đăng ký gói
- FR-03.1 Tạo đăng ký: chọn hội viên, gói, ngày bắt đầu, giảm giá, nhân viên sale, PT (bắt buộc với gói PT). Mã `DK000001`.
- FR-03.2 Tự tính `endDate`, `finalAmount`; tùy chọn thu tiền ngay (tạo phiếu thu đầu tiên).
- FR-03.3 Hủy đăng ký (CANCELLED) khi chưa phát sinh thu tiền.
- FR-03.4 Bảo lưu gói: tạo kỳ bảo lưu (từ ngày, số ngày, lý do), ngày kết thúc gói tự lùi; kết thúc sớm hoặc hủy kỳ bảo lưu, trả lại số ngày chưa dùng (BR-18).

### M04. Thu tiền và công nợ
- FR-04.1 Lập phiếu thu cho một đăng ký, cho phép thu nhiều lần. Mã `PT000001`. Phương thức: tiền mặt, chuyển khoản, thẻ.
- FR-04.2 Danh sách công nợ: các đăng ký có `finalAmount − tổng đã thu > 0`.
- FR-04.3 Mỗi phiếu thu tự sinh hoa hồng sale cho nhân viên sale của đăng ký.
- FR-04.4 In phiếu thu nội bộ khổ A5 (hoặc lưu PDF): số tiền bằng số và bằng chữ, chỗ ký; phiếu đã hủy in dấu ĐÃ HỦY (BR-20).

### M05. Check-in
- FR-05.1 Lễ tân nhập mã/số điện thoại hội viên, hệ thống kiểm tra quyền tập và ghi lượt vào.
- FR-05.2 Hiển thị cảnh báo: còn nợ, sắp hết hạn, hết buổi PT.
- FR-05.3 Check-out (tùy chọn) và danh sách hội viên đang có mặt.
- FR-05.4 Check-in bằng mã QR trên điện thoại hội viên: quét bằng máy quét USB hoặc camera của máy quầy (BR-31).

### M06. Lịch lớp và PT
- FR-06.1 Quản lý loại lớp; tạo buổi lớp (loại lớp, HLV, phòng, giờ, sức chứa).
- FR-06.2 Đặt chỗ cho hội viên; HLV/lễ tân điểm danh (ATTENDED/NO_SHOW).
- FR-06.3 Đặt lịch PT 1-1 từ đăng ký gói PT; xác nhận hoàn thành buổi PT.
- FR-06.4 Xem lịch theo tuần; HLV chỉ thấy lịch của mình.
- FR-06.5 Lịch PT cố định theo khung giờ của học viên: gợi ý HLV còn rảnh, tự sinh đủ buổi, báo ngày vướng, đổi khung giờ giữa khóa, dời từng buổi (BR-33).
- FR-06.6 Trừ buổi khi hội viên vắng không báo trước, theo tham số (BR-35).

### M07. Nhân sự và chấm công
- FR-07.1 CRUD nhân viên: mã `NV001`, chức vụ, lương cơ bản, phụ cấp, ngày vào làm. Tạo tài khoản đăng nhập cho nhân viên.
- FR-07.2 Chấm công theo ngày: giờ vào, giờ ra, trạng thái; hệ thống tự tính số phút đi muộn.
- FR-07.3 Bảng chấm công tháng dạng lưới nhân viên × ngày.

### M08. Hoa hồng và lương
- FR-08.1 Danh sách hoa hồng theo kỳ, theo nhân viên, theo loại.
- FR-08.2 Lập bảng lương kỳ YYYY-MM (DRAFT), tính lại được khi còn DRAFT; duyệt (APPROVED) thì khóa.
- FR-08.3 Xem phiếu lương từng nhân viên; HLV xem phiếu lương/hoa hồng của chính mình.

### M09. Báo cáo
- FR-09.1 Dashboard: doanh thu thực thu tháng, số hội viên đang tập, check-in hôm nay, tổng công nợ, gói sắp hết hạn, biểu đồ doanh thu 6 tháng.
- FR-09.2 Báo cáo doanh thu theo tháng, theo gói, theo phương thức thanh toán.
- FR-09.3 Báo cáo hội viên mới, lượt check-in theo ngày/khung giờ, hoa hồng theo nhân viên.
- FR-09.4 Báo cáo giữ chân: tỷ lệ gia hạn theo tháng và theo gói; danh sách hội viên có nguy cơ nghỉ tập theo tần suất đến tập (BR-29).
- FR-09.5 Báo cáo doanh thu chưa thực hiện theo tháng: phân bổ tiền gói theo ngày sử dụng hoặc theo buổi PT, đối chiếu với doanh thu thực thu (BR-30).
- FR-09.6 Đánh giá của hội viên theo tháng: điểm theo người dạy, theo lớp, từng phiếu, lọc điểm thấp; HLV chỉ xem phần tổng hợp về mình (BR-40).

### M10. Hệ thống
- FR-10.1 Đăng nhập/đăng xuất; khóa tài khoản.
- FR-10.2 Phân quyền theo vai trò (ma trận tại GYM-TK-04).
- FR-10.3 Quản lý bảng tham số có mốc hiệu lực (GYM-TK-06).
- FR-10.4 Nhật ký thao tác: ghi người, thời điểm, hành động, đối tượng, IP của mọi thao tác ghi dữ liệu, đăng nhập, in phiếu; quản lý xem và lọc (BR-19).
- FR-10.5 Chatbot tư vấn khách hàng (trang công khai `/tu-van`, không cần đăng nhập): hỏi đáp tiếng Việt về gói tập, bảng giá, lịch lớp nhóm, giờ mở cửa, cách đăng ký; hội viên tra cứu gói của mình bằng mã hội viên và số điện thoại; chạy offline, dùng AI (Gemini) khi có khóa API cho câu hỏi chung; dữ liệu cá nhân hội viên không gửi AI (BR-22).
- FR-10.6 Vai trò Nhân viên kinh doanh chỉ xem dữ liệu của mình (BR-21).

### M12. Cổng hội viên
- FR-12.1 Lễ tân cấp mã kích hoạt dùng một lần, cấp lại khi hội viên quên mật khẩu, khóa và mở khóa tài khoản cổng (BR-28).
- FR-12.2 Hội viên kích hoạt, tự đặt mật khẩu, đăng nhập bằng mã hội viên hoặc số điện thoại.
- FR-12.3 Hội viên xem thẻ QR, gói, công nợ, phiếu thu, lượt vào và lịch sắp tới của chính mình.
- FR-12.4 Hội viên tự đặt và hủy chỗ lớp nhóm (BR-32).
- FR-12.5 Hội viên gửi yêu cầu lịch tập PT, thương lượng khung giờ với lễ tân, đồng ý để hệ thống xếp lịch (BR-34).
- FR-12.6 Hội viên xem lịch PT và báo nghỉ trước hạn (BR-35).
- FR-12.7 Khách chưa có tài khoản đăng ký hội viên tại `/dang-ky`: họ tên, số điện thoại, tự đặt mật khẩu, một hoặc nhiều gói, giờ muốn tập, đồng ý xử lý dữ liệu cá nhân (BR-36).
- FR-12.8 Lễ tân nhận báo có đăng ký mới, gọi xác nhận, duyệt hoặc từ chối; duyệt thì hệ thống giả định đã thu đủ tiền, kích hoạt gói và khách đăng nhập được cổng (BR-36, BR-37).
- FR-12.9 Hội viên nhắn phòng gym theo loại việc (hỏi về gói tập, xin bảo lưu, góp ý, việc khác), xem trả lời trên cổng; lễ tân trả lời, quản lý thấy tin chưa ai trả lời (BR-39).
- FR-12.10 Hội viên chấm 1 đến 5 sao cho buổi tập và người dạy, kèm nhận xét, sau lớp nhóm hoặc buổi PT đã tập (BR-40).

## 4. Yêu cầu phi chức năng

| Mã | Yêu cầu |
|---|---|
| NFR-01 | Giao diện tiếng Việt, responsive (máy tính, máy tính bảng tại quầy lễ tân) |
| NFR-02 | Định dạng tiền `1.000.000 đ`, ngày `dd/mm/yyyy`, múi giờ Asia/Ho_Chi_Minh |
| NFR-03 | Mật khẩu băm bcrypt; phiên đăng nhập JWT trong cookie httpOnly, hết hạn 8 giờ |
| NFR-04 | Kiểm tra quyền ở cả tầng điều hướng (proxy) và tầng xử lý (server action) |
| NFR-05 | Dữ liệu đầu vào kiểm tra bằng zod ở phía server |
| NFR-06 | Thao tác nghiệp vụ nhiều bảng (thu tiền + hoa hồng, xác nhận PT + hoa hồng) chạy trong transaction |
| NFR-07 | Chạy demo cục bộ bằng một lệnh, CSDL SQLite, có dữ liệu mẫu |

## 5. Quy tắc nghiệp vụ

Xem chi tiết tại GYM-TK-05 (quy tắc tính toán) và GYM-TK-06 (bảng tham số).
