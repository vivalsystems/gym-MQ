# ADR-003. Khóa chống gửi lặp (idempotency key) cho thu tiền và đăng ký gói

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-24 (một lần bấm "Thu tiền" chỉ sinh tối đa một phiếu thu)

## Bối cảnh

Nút gửi đã bị vô hiệu khi đang xử lý, nhưng vẫn có thể gửi lặp: mạng chậm và trình duyệt gửi lại, lễ tân mở hai tab, bấm F5 trên kết quả. Với thu tiền, gửi lặp = hai phiếu thu + hai lần hoa hồng sale. Khóa dòng (ADR-001) không chặn được, vì lần gửi thứ hai **hợp lệ** nếu còn công nợ.

## Quyết định

- Trang sinh một UUID (`randomUUID()`) mỗi lần hiển thị form, gửi kèm trong trường ẩn `requestKey`.
- `Payment.requestKey` và `Subscription.requestKey` có ràng buộc UNIQUE (cho phép `NULL` với bản ghi tạo trong code).
- Server: sau khi khóa đăng ký, nếu đã có phiếu với khóa này:
  - cùng đăng ký, cùng số tiền, cùng phương thức → **trả lại phiếu cũ** (`replayed = true`), không ghi gì thêm, không ghi nhật ký lần hai;
  - khác → báo lỗi "Khóa gửi đã dùng cho một phiếu thu khác".
- Hai yêu cầu cùng khóa lọt qua cùng lúc (khác đăng ký) → UNIQUE chặn một bên, bên đó đọc lại phiếu đã lập.
- Thu tiền thành công → trang được làm mới → khóa mới cho lần thu tiếp theo.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Chỉ vô hiệu nút gửi ở giao diện | Không chặn được gửi lại ở tầng mạng hay hai tab |
| Chặn "hai phiếu cùng số tiền trong 1 phút" | Chặn nhầm khi khách thật sự trả hai lần cùng số tiền; quy tắc mơ hồ, khó kiểm thử |
| Bảng riêng lưu khóa có hạn dùng (như Stripe) | Đúng cho API công khai; với form nội bộ, một cột UNIQUE trên chính phiếu thu là đủ và dễ giải thích |

## Hệ quả

- (+) Thao tác thu tiền an toàn khi gửi lại; đúng chuẩn của các cổng thanh toán (Stripe, VNPay yêu cầu mã giao dịch duy nhất của bên gửi).
- (+) Là nền để tích hợp cổng thanh toán thật sau này: mã đơn hàng gửi cổng chính là `requestKey`, callback (IPN) đến nhiều lần vẫn chỉ ghi một phiếu.
- (−) Khóa không có hạn dùng; với quy mô một phòng gym, số lượng khóa = số phiếu thu, không đáng kể.

## Truy vết

- Mã: `src/lib/services/payment.ts` (`createPaymentTx`, `createPayment`), `subscription.ts`, `src/lib/action.ts` (`zRequestKey`), `src/app/(app)/subscriptions/[id]/page.tsx`, `subscriptions/new/page.tsx`.
- Test: `tests/unit/thiet-ke.test.mts` (BR-24), `tests/pg/tranh-chap.test.mts` (8 yêu cầu cùng khóa cùng lúc → 1 phiếu).
