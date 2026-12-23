# ADR-014. Quy mô dữ liệu: đo tải bằng công cụ trong repo, không để số tham số SQL tăng theo dữ liệu

- Trạng thái: Chấp nhận, 23/12/2026
- Quy tắc liên quan: BR-04, BR-08, BR-10, BR-23 (kiểm lại sau khi ép tải)

## Bối cảnh

Dữ liệu mẫu chỉ có 90 hội viên. Test chức năng đều xanh, nhưng khi nạp 1.090 hội viên trên SQLite thì Tổng quan, Hội viên và Công nợ trả lỗi 500. Prisma từ chối câu lệnh có quá nhiều tham số (P2029): khoảng 1.000 với SQLite, khoảng 32.000 với PostgreSQL. Test đếm truy vấn (ADR-009) không bắt được, vì số câu truy vấn vẫn cố định, chỉ câu truy vấn dài ra.

## Quyết định

1. Số tham số của một câu SQL không được tăng theo số bản ghi:
   - danh sách id dài chia lô (`MAX_IN` trong `paidMap`);
   - danh sách dài không dùng `include`/`select` lồng nhau; tách truy vấn theo điều kiện chung rồi ghép trong bộ nhớ;
   - không lọc bằng truy vấn con trên quan hệ (`some`) trong báo cáo quét toàn bảng, vì rất chậm trên SQLite.
2. Trang dựng lại sau mỗi thao tác (Check-in) chỉ hiện số dòng giới hạn, tổng đếm riêng.
3. Đo tải là một lệnh trong repo, `npm run load:test` (GYM-DT-01): dựng CSDL riêng, bắn yêu cầu HTTP thật, đối chiếu CSDL sau khi đo.
4. Chưa thêm chỉ mục. Điểm nghẽn đo được là CPU của tiến trình Node.js. Nếu số check-in vượt vài trăm nghìn dòng, chỉ mục đầu tiên nên thêm là `CheckIn(checkInAt)`: thử trên bản sao SQLite có 291.000 dòng, câu đếm lượt trong ngày giảm từ 29 ms còn 0,05 ms.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Công cụ đo có sẵn (k6, JMeter, autocannon) | Phải cài thêm; mã Server Action đổi theo mỗi lần build nên vẫn phải viết phần đọc form và đối chiếu CSDL |
| Chỉ hỗ trợ PostgreSQL | Bản demo SQLite là yêu cầu NFR-07; giới hạn của PostgreSQL chỉ cao hơn chứ không mất đi |
| Lưu sẵn công nợ, số liệu Tổng quan để khỏi tính lại | Trái nguyên tắc không lưu số suy ra được (dễ lệch); ở quy mô 1.000 hội viên chưa cần |
| Chạy nhiều tiến trình Node.js để dùng hết các lõi | Là hướng mở rộng khi cần; bộ giới hạn tần suất của trang tư vấn đang nằm trong bộ nhớ một tiến trình, phải chuyển ra ngoài trước |
| Đo tải trong CI | Máy CI dùng chung, số liệu dao động nên dễ báo sai; CI chỉ chạy test quy mô 1.200 hội viên |

## Hệ quả

- (+) Mọi màn hình trong phép đo chạy được với 5.090 hội viên trên cả hai CSDL.
- (+) Có số liệu nền để so sau mỗi lần thêm tính năng (`--so-voi`).
- (−) Trang Check-in không còn hiện đủ mọi lượt trong ngày khi có hơn 50 lượt; danh sách đang có mặt vẫn đủ.
- (−) Tổng quan, Công nợ, Giữ chân vẫn đọc toàn bộ đăng ký rồi tính trong bộ nhớ, thời gian tăng gần tuyến tính theo số hội viên.
- (−) Danh sách đang có mặt vẫn dùng `include`, nên trên SQLite sẽ lỗi nếu có hơn khoảng 1.000 lượt chưa check-out trong một ngày.

## Truy vết

- Mã: `src/lib/services/subscription.ts` (`paidMap`), `report.ts`, `giu-chan.ts`, các trang `members`, `checkin`, `payments`; `scripts/do-tai/`.
- Test: `tests/unit/quy-mo-lon.test.mts`.
- Số liệu: [GYM-DT-01](../do-tai/GYM-DT-01-do-tai.md).
