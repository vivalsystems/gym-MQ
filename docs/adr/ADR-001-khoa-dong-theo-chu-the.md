# ADR-001. Khóa dòng theo chủ thể cho thao tác "kiểm tra rồi ghi"

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-23 (toàn vẹn khi thao tác đồng thời)

## Bối cảnh

Nhiều nghiệp vụ có dạng **kiểm tra rồi ghi**: thu tiền (cộng đã thu, so với công nợ, rồi lập phiếu), đặt lớp (đếm chỗ, rồi tạo lượt đặt), check-in (tìm lượt đang mở, rồi tạo lượt), xác nhận buổi PT, bảo lưu.

PostgreSQL mặc định mức cô lập **READ COMMITTED**: hai transaction chạy cùng lúc đều đọc số liệu cũ, cùng thấy hợp lệ, cùng ghi. Ví dụ: công nợ còn 600.000 đ, hai lễ tân cùng thu 400.000 đ → cả hai phiếu được lập, thu vượt 200.000 đ. SQLite (bản demo) không lộ lỗi này vì mỗi lúc chỉ một transaction được ghi.

## Quyết định

Đầu mỗi transaction nghiệp vụ, khóa **một dòng đại diện cho chủ thể** bằng `SELECT … FOR UPDATE`, sau đó mới đọc và kiểm tra:

| Nghiệp vụ | Dòng bị khóa | Lý do chọn dòng này |
|---|---|---|
| Thu tiền, hủy phiếu thu, hủy đăng ký, bảo lưu, xếp/xác nhận buổi PT | `Subscription` | Công nợ, số buổi, số lần bảo lưu đều tính trên một đăng ký |
| Check-in | `Member` | "Một lượt mở mỗi ngày" là quy tắc của hội viên, không của đăng ký |
| Đặt chỗ, đổi trạng thái đặt chỗ | `ClassSession` | Sức chứa là của buổi lớp |
| Tạo buổi lớp, xếp PT | `Employee` (HLV) | Chống trùng lịch là quy tắc của HLV |
| Sinh mã nghiệp vụ (HV, DK, PT…) | Khóa theo tên `pg_advisory_xact_lock` | "Mã lớn nhất + 1" không gắn với dòng nào |

- **Thứ tự khóa cố định**: luôn khóa đăng ký trước, sau đó mới tới HLV/mã. Hai transaction không bao giờ chờ nhau vòng tròn, nên deadlock gần như không xảy ra.
- **Thử lại**: `runTx` thử lại tối đa 3 lần khi CSDL báo deadlock/xung đột ghi (P2034).
- SQLite: `lockRow` không làm gì (SQLite đã tuần tự hóa transaction ghi).

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Nâng cả hệ thống lên `SERIALIZABLE` | Đúng nhưng mọi transaction có thể bị hủy và phải thử lại; khó giải thích lỗi cho người dùng; chậm hơn khi đông |
| Khóa cả bảng | Đơn giản nhưng hai hội viên khác nhau cũng phải xếp hàng |
| Một khóa chung theo hội viên cho mọi thao tác | Khóa quá rộng: thu tiền gói này chặn cả đặt lớp, check-in của cùng hội viên. Chọn đúng chủ thể của từng quy tắc (đăng ký, buổi lớp, HLV) thì khóa hẹp hơn, ít chờ hơn |
| Khóa lạc quan (cột `version`) | Phải thêm cột vào nhiều bảng và xử lý thử lại ở giao diện; thừa với quy mô một phòng gym |

## Hệ quả

- (+) Chủ thể khác nhau vẫn chạy song song; chỉ thao tác trên **cùng** đăng ký/buổi lớp/hội viên phải chờ, thường vài mili giây.
- (+) Mã nguồn giải thích được: một dòng `lockRow(...)` ở đầu mỗi hàm nghiệp vụ.
- (−) Dùng SQL thô (`$queryRawUnsafe`) vì Prisma chưa có API `FOR UPDATE`; tên bảng lấy từ danh sách cố định, không từ dữ liệu người dùng.
- (−) Người viết hàm nghiệp vụ mới phải nhớ khóa. Lưới an toàn: ADR-002 (CSDL chặn) và ADR-005 (test bắt lỗi).

## Truy vết

- Mã: `src/lib/services/concurrency.ts` (`lockRow`, `lockName`, `runTx`); `payment.ts`, `subscription.ts`, `checkin.ts`, `schedule.ts`, `freeze.ts`, `codes.ts`.
- Test: `tests/pg/tranh-chap.test.mts` (8 yêu cầu đồng thời mỗi kịch bản). Đối chứng: tắt `lockRow` thì 4/7 test đỏ (thu vượt công nợ, vượt sức chứa lớp, trùng mã phiếu, gửi lặp).
