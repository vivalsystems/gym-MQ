# ADR-013. Doanh thu chưa thực hiện: tính lại từ dữ liệu gốc, không lưu bút toán phân bổ

- Trạng thái: Chấp nhận, 23/12/2026
- Quy tắc: BR-30, liên quan BR-04 (công nợ), BR-11 (buổi PT), BR-17 (doanh thu thực thu), BR-18 (bảo lưu)

## Bối cảnh

Phòng gym thu tiền trước cho cả gói (1 đến 12 tháng, hoặc 12 đến 24 buổi PT). Báo cáo BR-17 ghi toàn bộ số thu vào tháng thu, nên tháng bán được nhiều gói dài trông như lãi lớn, trong khi phòng gym còn phải phục vụ nhiều tháng sau. Quản lý cần biết hai số mà BR-17 không cho thấy: tháng này đã **cung cấp dịch vụ** trị giá bao nhiêu, và còn **giữ bao nhiêu tiền của dịch vụ chưa cung cấp**.

## Căn cứ kế toán tham khảo

Rà soát ngày 23/12/2026 qua các trang tra cứu pháp luật và kế toán, **chưa đối chiếu với bản gốc trên Công báo**. Báo cáo này là báo cáo quản trị, không phải sổ kế toán hay báo cáo tài chính.

| Văn bản | Nội dung dùng cho thiết kế |
|---|---|
| Chuẩn mực kế toán số 14, ban hành theo Quyết định 149/2001/QĐ-BTC ngày 31/12/2001, đoạn 16, 17 | Dịch vụ liên quan nhiều kỳ thì doanh thu từng kỳ ghi theo phần công việc đã hoàn thành |
| Như trên, đoạn 20 | Phần đã hoàn thành không phụ thuộc các khoản thanh toán định kỳ hay tiền ứng trước của khách |
| Như trên, đoạn 21 | Dịch vụ gồm nhiều hoạt động không tách biệt được thì ghi theo phương pháp bình quân; có một hoạt động cơ bản thì ghi theo hoạt động đó |
| Thông tư 99/2025/TT-BTC, hiệu lực từ 01/01/2026 (Điều 31 khoản 1), thay Thông tư 200/2014/TT-BTC | Tài khoản 3387 "Doanh thu chờ phân bổ"; chỉ ghi khi đã thực thu tiền, không ghi đối ứng tài khoản 131 |
| Thông tư 133/2016/TT-BTC (doanh nghiệp nhỏ và vừa) | Tài khoản 3387 "Doanh thu chưa thực hiện", cùng nguyên tắc chỉ ghi khi đã thu tiền. Tại ngày rà soát chưa thấy văn bản thay thế được ban hành, mới có dự thảo |

Chưa chắc chắn, cần kế toán xác nhận khi dùng thật:

- Số điều, khoản quy định tài khoản 3387 trong hai thông tư: chưa đối chiếu nên không ghi.
- Tiền trả trước cho gói tập thuộc tài khoản 3387 hay là "người mua trả tiền trước" (tài khoản 131). Hai thông tư đều loại khoản người mua ứng trước mà chưa được cung cấp dịch vụ khỏi 3387. GymApp không hạch toán tài khoản nên chỉ đo số tiền, không kết luận tài khoản.
- Thời điểm ghi nhận các buổi PT hết hạn không dùng: chưa tìm thấy quy định riêng trong các văn bản trên.

## Quyết định

1. **Không thêm bảng, không lưu số phân bổ.** Số tại ngày chốt D bất kỳ là hàm của dữ liệu gốc: đăng ký, phiếu thu hợp lệ, buổi PT hoàn thành, kỳ bảo lưu.
2. **Thước đo theo loại gói.** Gói thời hạn: số ngày đã dùng trên `durationDays`. Gói PT: số buổi hoàn thành trên `sessionsTotal`. Gói PT có kèm quyền vào phòng tập (BR-07) nhưng hoạt động cơ bản là buổi tập với HLV nên chia theo buổi.
3. **Làm tròn trên số lũy kế.** Doanh thu một kỳ = lũy kế cuối kỳ − lũy kế đầu kỳ. Cộng mọi kỳ luôn đúng bằng `finalAmount`, không dồn sai số.
4. **Xử lý từng trường hợp:**

   | Trường hợp | Cách tính |
   |---|---|
   | Bảo lưu | Ngày bảo lưu không tính là ngày đã dùng, số lũy kế đứng yên; ngày kết thúc đã lùi (BR-18) nên gói vẫn chạy đủ `durationDays` |
   | Phiếu thu bị hủy | Coi như chưa từng thu ở mọi kỳ, đúng cách BR-17 đang làm, nên hai báo cáo luôn khớp nhau |
   | Gói còn công nợ | Chưa thực hiện chỉ tính trên tiền đã thu. Phần dịch vụ đã dùng vượt số đã trả hiện ở cột riêng "Đã dùng, chưa thu tiền", không bù trừ giữa các hội viên |
   | Gói PT hết hạn còn buổi | Đến ngày kết thúc thì ghi nhận nốt phần còn lại (phòng gym hết nghĩa vụ phục vụ), hiện riêng dòng "buổi PT hết hạn không dùng" |
   | Mua trước, chưa đến ngày bắt đầu | Toàn bộ tiền là chưa thực hiện |
   | Đăng ký đã hủy | Loại khỏi báo cáo (chỉ hủy được khi không còn phiếu thu hợp lệ) |

5. **Tự đối chiếu trên màn hình.** Tổng thu trong kỳ lấy bằng truy vấn riêng, đúng định nghĩa BR-17, rồi so với số dư tính từ từng đăng ký. Lệch dù 1 đồng thì nhãn "Khớp" chuyển thành "Lệch" kèm số tiền.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Bảng bút toán phân bổ, chạy định kỳ cuối tháng | Phải sinh lại hoặc đảo bút toán mỗi khi bảo lưu, kết thúc bảo lưu sớm, hủy phiếu; cần tác vụ nền và khóa kỳ. Phù hợp phần mềm kế toán hơn là app vận hành |
| Chia đều theo tháng | Gói bắt đầu giữa tháng bị sai; gói 30 ngày vắt qua hai tháng không chia được |
| Gói PT chia theo ngày | Hội viên không tập buổi nào vẫn ghi doanh thu, lệch với hoa hồng PT vốn tính theo buổi (BR-11) |
| Phân bổ số tiền đã thu thay vì thành tiền | Trả góp từng phần làm đơn giá ngày thay đổi theo tiến độ trả, trái nguyên tắc ở đoạn 20 nêu trên |
| Thay luôn BR-17 | Quản lý vẫn cần số tiền mặt thu vào; hoa hồng sale cũng tính trên thực thu (BR-12) |

## Hệ quả

- (+) Không có migration, không có dữ liệu dẫn xuất cần đồng bộ; xem lại được bất kỳ tháng nào.
- (+) Năm câu truy vấn cố định, có test chống N+1 (ADR-009).
- (−) Số của tháng cũ thay đổi nếu sau đó hủy phiếu thu của tháng ấy. Muốn cố định số đã báo cáo thì cần chức năng khóa kỳ, chưa làm.
- (−) Nạp toàn bộ đăng ký chưa hủy vào bộ nhớ. Đủ cho một phòng gym; dữ liệu nhiều năm thì cần chốt số dư đầu năm.
- (−) Giá gói chưa tách thuế GTGT, nên số doanh thu là số theo giá bán.

## Truy vết

- Mã nguồn: `src/lib/services/doanh-thu-chua-thuc-hien.ts`, `src/app/(app)/reports/doanh-thu-chua-thuc-hien/page.tsx`, `src/components/deferred-chart.tsx`.
- Quyền: kế thừa `/reports` (Quản lý, Kế toán), trang kiểm lại bằng `requireRole`.
- Kiểm thử: `tests/unit/doanh-thu-chua-thuc-hien.test.mts` (15 ca), `tests/unit/so-truy-van.test.mts`, e2e TC30.
