# ADR-011. Cổng hội viên: tài khoản riêng, mã QR có hạn, tự đặt lớp

- Trạng thái: Chấp nhận, 22/12/2026
- Quy tắc: BR-28 (tài khoản cổng), BR-31 (mã QR check-in), BR-32 (tự đặt, tự hủy lớp); liên quan BR-07, BR-08, BR-10, BR-23, BR-25, BR-26

## Bối cảnh

Trước đây hội viên không đăng nhập: muốn biết hạn gói, công nợ hay đặt lớp đều phải hỏi lễ tân. Giờ cao điểm, lễ tân phải gõ từng mã hội viên để check-in. Mở hệ thống cho hội viên đặt ra ba câu hỏi: định danh bằng gì, làm sao để tài khoản hội viên không chạm được vào phần nội bộ, và mã QR phải thế nào để ảnh chụp gửi cho bạn không dùng được.

## Quyết định

**1. Bảng `MemberAccount` riêng, phiên riêng (BR-28).**
- Không thêm vai trò MEMBER vào `User`. Ma trận quyền, `requireRole` và bảng `User` giữ nguyên nghĩa "nhân viên".
- Cookie `gym_member`, chỉ gửi tới đường dẫn `/hoi-vien`. JWT cùng khóa ký với nhân viên nhưng khác `aud` (`gym-member`, `gym-staff`), nên chép token từ cookie này sang cookie kia cũng bị từ chối.
- Mỗi yêu cầu của cổng đối chiếu CSDL: `isActive`, `sessionVersion`, trạng thái hội viên. Khóa cổng hoặc cấp lại mã thì phiên trên mọi thiết bị hết hiệu lực ngay, dù JWT còn hạn 7 ngày.
- `memberId` luôn lấy từ phiên, không nhận từ form hay URL. Truy vấn của cổng (`services/portal.ts`) chỉ chọn cột hội viên được xem.

**2. Kích hoạt bằng mã lễ tân cấp.** Lễ tân bấm "Cấp mã kích hoạt" ở hồ sơ hội viên, đọc mã 8 chữ số cho hội viên tại quầy. Mã dùng một lần, hết hạn sau `PORTAL_ACTIVATION_HOURS` giờ, CSDL chỉ lưu bản băm. Hội viên tự đặt mật khẩu, lễ tân không biết. Quên mật khẩu thì cấp lại mã: không cần dịch vụ SMS hay email. Dò mã và dò mật khẩu bị chặn bằng bộ đếm của BR-26, đếm riêng với nhân viên để hội viên gõ sai trên wifi phòng tập không khóa IP của máy lễ tân.

**3. Mã QR ký HMAC, đổi liên tục (BR-31).** Nội dung là 40 chữ số:

| Vị trí | Độ dài | Nội dung |
|---|---|---|
| 1–2 | 2 | Phiên bản định dạng, `10` |
| 3–10 | 8 | `Member.id` |
| 11–20 | 10 | Thời điểm hết hạn (giây Unix) |
| 21–40 | 20 | HMAC-SHA256 của 20 chữ số trước, rút gọn (khoảng 66 bit) |

- Hạn `QR_TTL_SECONDS` giây; điện thoại tự lấy mã mới trước khi mã cũ hết hạn.
- **Chỉ dùng chữ số** vì máy quét USB "gõ" nội dung như bàn phím: có chữ cái thì bộ gõ Telex trên máy lễ tân biến đổi chuỗi và chữ ký sai. Mã toàn số còn cho hình QR thưa, camera dễ đọc.
- Không lưu mã vào CSDL: kiểm bằng chữ ký. Khóa HMAC dẫn xuất từ `AUTH_SECRET`, tách khỏi khóa ký JWT.
- Quét QR đi vào đúng hàm `checkIn` của BR-07, BR-08: vẫn kiểm gói, bảo lưu, cảnh báo nợ, chặn vào hai lần.
- Quầy quét bằng máy quét USB (vào ô nhập sẵn có) hoặc camera trong trình duyệt (thư viện jsQR, giải mã ngay trên máy quầy, không gửi hình đi đâu).

**4. Tự đặt lớp (BR-32)** dùng chung lõi `bookClassTx` với lễ tân (BR-10), thêm ba điều kiện: lớp chưa bắt đầu và trong `SELF_BOOKING_DAYS_AHEAD` ngày tới; không chồng giờ lớp khác đã đặt; tự hủy trước giờ lớp ít nhất `SELF_CANCEL_HOURS` giờ. Thứ tự khóa: buổi lớp, rồi hội viên.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Thêm vai trò MEMBER vào `User` | Mọi `requireSession` hiện có (chỉ hỏi "đã đăng nhập chưa") sẽ mở cho hội viên; quên một chỗ là lộ dữ liệu nội bộ |
| Đăng nhập bằng mã hội viên và số điện thoại (như tra cứu ở `/tu-van`) | Người quen biết cả hai; đủ cho tra cứu, không đủ cho đặt/hủy lớp và check-in |
| OTP qua SMS/Zalo | Cần dịch vụ trả phí và Internet khi bảo vệ. Mã cấp tại quầy còn gắn với việc lễ tân gặp đúng người |
| QR tĩnh chứa mã hội viên | Chụp ảnh một lần là dùng mãi |
| QR chứa JWT | Khoảng 200 ký tự có chữ cái: hình dày, vướng bộ gõ tiếng Việt |
| Lưu mỗi mã QR vào CSDL để dùng đúng một lần | Mỗi điện thoại mở thẻ ghi một dòng mỗi phút. Trong thời hạn 60 giây, BR-08 đã chặn lượt vào thứ hai |
| `BarcodeDetector` có sẵn của trình duyệt | Không có trên mọi trình duyệt và hệ điều hành; jsQR chạy như nhau ở mọi nơi |

## Hệ quả

- (+) Lễ tân bớt gõ mã; hội viên tự xem gói, công nợ, lịch.
- (+) Phần nội bộ không đổi quyền. Token nhân viên có thêm `aud`, nên sau khi nâng bản nhân viên phải đăng nhập lại một lần.
- (−) Trong 60 giây, ảnh chụp gửi ngay cho người khác vẫn quét được. Màn hình hiện tên để lễ tân đối chiếu; hồ sơ chưa có ảnh hội viên (hướng phát triển).
- (−) Camera trong trình duyệt cần HTTPS hoặc localhost. Vào bằng `http://IP` qua VPN thì dùng máy quét USB.
- (−) Đổi `AUTH_SECRET` thì mọi phiên và mã QR đang hiện đều hết hiệu lực.
- Chưa có: hội viên tự đăng ký trực tuyến, đặt lịch PT, thanh toán, thông báo đẩy.

## Truy vết

- Mã nguồn: `src/app/hoi-vien/`, `src/lib/member-session.ts`, `src/lib/member-auth.ts`, `src/lib/services/{portal-account,portal,qr-token,schedule,checkin}.ts`, `src/app/(app)/checkin/qr-camera.tsx`, `src/app/(app)/members/[id]/portal-account-card.tsx`.
- Migration: `20261222120000_cong_hoi_vien` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/cong-hoi-vien.test.mts` (13 ca), `tests/unit/so-truy-van.test.mts` (danh sách lớp không N+1), `tests/pg/tranh-chap.test.mts` (BR-28, BR-32), e2e TC29, TC29b–d.
