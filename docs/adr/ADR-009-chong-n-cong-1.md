# ADR-009. Chống truy vấn N+1 bằng test đếm câu truy vấn

- Trạng thái: Chấp nhận, 21/12/2026

## Bối cảnh

Lỗi N+1: lấy danh sách N dòng (1 truy vấn) rồi với mỗi dòng lại truy vấn thêm (N truy vấn). Với dữ liệu demo thì không thấy chậm; với vài trăm hội viên, nhân viên thì màn hình chậm dần theo dữ liệu. Lỗi này không làm sai kết quả nên test nghiệp vụ không bắt được.

Rà soát tìm thấy `computePayroll` có N+1: với mỗi nhân viên gọi 2 `groupBy` và 1 `create`. Đo thực tế: 23 câu SQL với 3 nhân viên, 41 câu với 9 nhân viên.

## Quyết định

- Sửa `computePayroll`: gom chấm công và hoa hồng của cả kỳ bằng 2 `groupBy` theo `employeeId`, tính trong bộ nhớ, ghi bằng một `createMany`. Số câu truy vấn nay cố định.
- Test `tests/unit/so-truy-van.test.mts`: dựng Prisma Client có bật sự kiện `query` (đếm câu SQL thật gửi xuống CSDL), chạy cùng một hàm trên dữ liệu N và 3N, khẳng định **số câu bằng nhau**. Áp cho 6 hàm: danh sách công nợ, sắp hết hạn, bảng điều khiển, doanh thu 6 tháng, báo cáo kỳ, tính bảng lương.
- Đối chứng: chạy test với mã `computePayroll` cũ → đỏ (23 ≠ 41).

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Đặt ngưỡng cứng "tối đa 20 truy vấn" | Ngưỡng tùy ý, đổi mã hợp lệ cũng có thể vượt; so sánh N với 3N đúng bản chất của N+1 |
| Đo thời gian chạy | Phụ thuộc máy, không ổn định trong CI |
| Đếm lời gọi Prisma (client extension) | Một lời gọi có `include` có thể sinh nhiều câu SQL; đếm câu SQL thật chính xác hơn |

## Hệ quả

- (+) Thêm màn hình/báo cáo mới chỉ cần thêm một dòng vào danh sách `cases` để được bảo vệ.
- (−) Chưa áp cho các trang (Server Component) đọc thẳng `db`; các trang danh sách dùng `include` nên không có N+1, nhưng chưa có test tự động cho chúng.

## Truy vết

- Mã: `src/lib/services/payroll.ts`.
- Test: `tests/unit/so-truy-van.test.mts`.
