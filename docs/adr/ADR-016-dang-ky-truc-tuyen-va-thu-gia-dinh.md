# ADR-016. Đăng ký hội viên trực tuyến, phiếu thu giả định

- Trạng thái: Chấp nhận, 29/12/2026
- Quy tắc: BR-36 (đăng ký trực tuyến), BR-37 (phiếu thu giả định); liên quan BR-04a, BR-17, BR-23, BR-28, BR-30, BR-33

## Bối cảnh

Khách mới phải tới quầy mới có hồ sơ. Chủ đề tài muốn khách tự đăng ký trên web, và khi lễ tân duyệt thì giả định đã thu tiền thành công, vì đồ án chưa kết nối cổng thanh toán.

## Quyết định

**1. Khách ghi vào bảng chờ, không tạo hội viên ngay.** Trang công khai chỉ thêm dòng `OnlineRegistration`. Lễ tân gọi xác nhận rồi duyệt; lúc đó `Member`, `Subscription`, `Payment`, `MemberAccount` mới sinh, trong một transaction. Đăng ký rác không làm bẩn danh sách hội viên.

**2. Không cho dò số điện thoại.** Khách nhận cùng một câu dù số mới, đang chờ hay đã là hội viên. Việc trùng chỉ hiện ở màn hình lễ tân.

**3. Phiếu thu giả định là một phương thức riêng, `method = ASSUMED`.** Phiếu bằng đúng thành tiền nên công nợ, check-in, cổng hội viên chạy không cần sửa. Báo cáo doanh thu lọc bỏ phương thức này và hiển thị số giả định ở dòng riêng. Báo cáo BR-30 bỏ cả đăng ký có phiếu giả định, nên vẫn đối chiếu khớp với BR-17.

**4. Dữ liệu cá nhân.** Căn cứ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, hiệu lực 01/01/2026 (Điều 38 khoản 1):

| Quy định | Cách làm |
|---|---|
| Điều 9 khoản 2: đồng ý chỉ có hiệu lực khi tự nguyện và biết rõ loại dữ liệu, mục đích, bên kiểm soát, quyền của mình | Ô đồng ý ghi đủ các nội dung này |
| Điều 9 khoản 3, khoản 4 điểm d: thể hiện rõ ràng; im lặng không phải là đồng ý | Ô không tích sẵn, máy chủ kiểm tra lại, lưu thời điểm và phiên bản nội dung |
| Điều 14 khoản 1 điểm b: xóa khi đã hoàn thành mục đích xử lý | Từ chối thì xóa họ tên, số điện thoại, ghi chú, mật khẩu; nhật ký không ghi các thông tin này |

Các điều khoản trên đối chiếu qua trang luật thứ cấp ngày 29/12/2026, chưa đối chiếu bản Công báo và nghị định hướng dẫn. Nội dung ô đồng ý cần người có chuyên môn pháp lý xem trước khi dùng thật.

**5. Khách tự đặt mật khẩu trên form (bổ sung 29/12/2026).** Dùng thử cho thấy khách được duyệt gói rồi mà không biết phải xin mã để có mật khẩu. Bản băm nằm ở bảng chờ, khi duyệt chuyển sang `MemberAccount` rồi xóa khỏi bảng chờ. Rủi ro: người lạ gửi trước bằng số của khách và đặt mật khẩu của mình. Xử lý: cùng số mà gửi hai mật khẩu khác nhau thì bỏ mật khẩu đã lưu, duyệt cấp mã kích hoạt; màn hình duyệt nhắc lễ tân chỉ duyệt khi khách nhận chính mình đã gửi.

**6. Khách cũ đăng ký thêm gói (bổ sung 30/12/2026).** Trước đây số đã có hồ sơ thì không duyệt được: lễ tân phải nhập lại gói trên hồ sơ cũ rồi bấm từ chối, nên khách mua thêm lại nằm trong thống kê từ chối. Nay duyệt một lần là các gói vào hồ sơ đang có.

- Hiện tên trong hồ sơ cạnh tên vừa gửi, khác nhau thì nhắc gọi xác nhận. Lúc duyệt máy chủ kiểm tra hồ sơ trùng số vẫn là hồ sơ lễ tân đã thấy.
- Mật khẩu gửi kèm luôn bị bỏ: ai biết số điện thoại của hội viên cũng gửi được đăng ký, dùng mật khẩu đó là mất tài khoản. Hội viên chưa có mật khẩu thì cấp mã kích hoạt, không dùng mật khẩu gửi kèm.
- Gói thời hạn mà gói còn hạn đã gồm hết quyền thì nối tiếp sau ngày hết hạn, để khách không trả hai lần cho cùng khoảng thời gian. So theo quyền (BR-38), không so theo tên gói: gói bán trước 29/12/2026 học được mọi lớp nên gói Kickboxing mua thêm cũng nối tiếp. Gói khác loại mà khách đang có sẵn quyền (như Kickboxing ở trên) thì tự bỏ tích, kèm lý do; lễ tân tích lại nếu khách muốn mua trước.
- Bỏ ràng buộc duy nhất trên `OnlineRegistration.memberId` vì một hội viên có thể đăng ký nhiều lần.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Khách gửi là thành hội viên ngay | Ai cũng tạo được hồ sơ bằng số của người khác |
| Báo "số điện thoại đã tồn tại" cho khách | Người lạ dò được ai là hội viên |
| Ghi phiếu giả định là Tiền mặt | Doanh thu thực thu bị thổi lên, quỹ không khớp |
| Lễ tân đặt mật khẩu mặc định (ví dụ 123456) | Ai biết số điện thoại của hội viên cũng đăng nhập được |
| Kích hoạt gói mà không lập phiếu | Gói hiện còn nợ, trái với giả định đã thu |

## Hệ quả

- (+) Bỏ giả định sau này chỉ cần thay bước lập phiếu bằng kết quả từ cổng thanh toán.
- (−) Nhận tiền thật thì kế toán hoặc quản lý phải hủy phiếu giả định rồi lập phiếu thu; chưa có nút chuyển một bước.
- (−) Lễ tân thấy đăng ký mới khi tải trang (menu, Tổng quan), chưa có thông báo đẩy.
- (−) Chưa xác thực số điện thoại bằng OTP; bước gọi xác nhận thay cho OTP. Lễ tân duyệt mà không hỏi khách có gửi đăng ký hay không thì người gửi giả số vẫn vào được cổng. Đăng ký chờ chưa tự hết hạn.
- (−) Giới hạn gửi theo IP chỉ tách được từng khách khi chạy bằng `server.mjs`; chạy `npm start` thì mọi khách dùng chung một hạn mức.

## Truy vết

- Mã nguồn: `src/lib/services/{registration,payment,report,doanh-thu-chua-thuc-hien}.ts`, `src/app/dang-ky/`, `src/app/(app)/duyet-dang-ky/`.
- Migration: `20261229120000_dang_ky_truc_tuyen`, `20261229160000_mat_khau_khi_dang_ky`, `20261229200000_dang_ky_them_goi` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/dang-ky-truc-tuyen.test.mts` (21 ca), `tests/pg/tranh-chap.test.mts` (BR-36), e2e TC34, TC35, TC35b, TC39, TC39b.
