---
ma_tai_lieu: GYM-TK-07
ten: Kịch bản và kết quả kiểm thử chức năng
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-07. Kiểm thử

Hai mức kiểm thử, cùng chạy tự động trên GitHub Actions mỗi lần đẩy code (`.github/workflows/ci.yml`):

1. **Kiểm thử tầng nghiệp vụ** (`npm run test:logic`, thư mục `tests/unit/`): gọi trực tiếp các hàm trong `src/lib/services` trên CSDL SQLite tạm tạo mới từ migration; mỗi ca kiểm một quy tắc BR-xx. Mục 1.
2. **Kiểm thử chức năng end-to-end** (`npm run test:e2e`): điều khiển trình duyệt thao tác như người dùng thật. Mục 2.

## 1. Kiểm thử tầng nghiệp vụ

Công cụ: trình chạy kiểm thử có sẵn của Node.js (`node:test`, `node:assert`), nạp TypeScript qua tsx. **Kết quả lần chạy 20/12/2026: 28/28 đạt.**

| Nhóm | Ca kiểm thử | Quy tắc | Dữ liệu và kết quả mong đợi |
|---|---|---|---|
| Ngày giờ | Quy về giờ VN | NFR-02 | 23:30 UTC 31/12/2026 thuộc kỳ 2027-01, ngày 01/01/2027 |
| Ngày giờ | Kỳ lương qua năm | BR-15 | Kỳ 2026-12: từ 01/12/2026 đến hết 31/12/2026; kỳ sau 2027-01 |
| Ngày giờ | Đọc ô nhập ngày/giờ | NFR-02 | "2026-12-20T08:15" = 01:15 UTC; tuần chứa CN 20/12 bắt đầu thứ Hai 14/12 |
| Định dạng | Tiền, ngày, tỷ lệ | NFR-02 | 1.500.000 đ; 05/03/2026; 5% |
| Đăng ký | Ngày kết thúc, thành tiền | BR-01, BR-03 | Gói 30 ngày từ 01/11/2026 hết hạn 30/11/2026; 600.000 − 60.000 = 540.000 đ |
| Đăng ký | Giảm giá vượt mức | BR-03 | Giảm 120.001 đ trên 600.000 đ bị từ chối |
| Đăng ký | Gói PT thiếu HLV | BR-02 | Bị từ chối |
| Công nợ | Thu nhiều lần, chặn thu vượt | BR-04 | Thu 200.000 rồi 400.000 = hết nợ; thu 400.001 bị từ chối |
| Hoa hồng | Tỷ lệ theo mốc hiệu lực | BR-12 | Phiếu 30/11/2026: 5%, 15.000 đ, kỳ 2026-11; phiếu 01/12/2026: 6%, 18.000 đ, kỳ 2026-12 |
| Hoa hồng | Hủy phiếu thu | BR-04a | Lý do < 5 ký tự bị từ chối; phiếu chuyển VOID, giữ lý do, hoa hồng bị gỡ, đã thu về 0 |
| Check-in | Quyền vào, cảnh báo, chặn lặp | BR-07, BR-08 | Không gói: từ chối; có gói còn nợ 500.000 đ: vào kèm cảnh báo; lần hai: từ chối |
| Lịch | Trùng lịch HLV | BR-09 | Buổi 18:30–19:30 chồng 18:00–19:00 bị từ chối |
| Lịch | Lớp đủ chỗ | BR-10 | Sức chứa 1, người thứ hai bị từ chối |
| PT | Hoàn thành buổi PT | BR-11 | Gói 3 buổi 900.000 đ: mỗi buổi hoa hồng 300.000 × 40% = 120.000 đ; xếp buổi thứ 4 bị từ chối; dùng hết 3 buổi thì EXPIRED |
| Chấm công | Đi muộn | BR-13 | Vào 08:15: LATE 15 phút; vào 08:05: PRESENT (miễn 10 phút) |
| Lương | Chặn ngày công, thưởng chuyên cần | BR-14, BR-15 | Tháng 10/2026 làm đủ 27 ngày: lương theo công = 6.000.000 đ (không vượt lương cơ bản); muộn 2 lần: thưởng 200.000 đ; có 1 ngày vắng: thưởng 0 |
| Bảo lưu | Bảo lưu từ hôm nay | BR-18 | Gói chuyển FROZEN, ngày kết thúc lùi 10 ngày, check-in bị từ chối |
| Bảo lưu | Hủy kỳ chưa qua ngày nào | BR-18 | Trả lại đủ 10 ngày, gói ACTIVE lại, kỳ chuyển CANCELLED |
| Bảo lưu | Ràng buộc tham số | BR-18 | 6 ngày bị từ chối (tối thiểu 7); 20 + 11 ngày bị từ chối (tối đa 30); lần thứ ba bị từ chối (tối đa 2 lần) |
| Bảo lưu | Quá khứ, chồng kỳ, PT trong kỳ | BR-18 | Ngày hôm qua bị từ chối; kỳ chồng bị từ chối; xếp PT vào ngày bảo lưu bị từ chối |
| Phiếu thu | Số tiền bằng chữ | BR-20 | 0 → "Không đồng"; 105 → "Một trăm lẻ năm đồng"; 1.250.000 → "Một triệu hai trăm năm mươi nghìn đồng"; 21.000 → "Hai mươi mốt nghìn đồng"; 1.000.000.000 → "Một tỷ đồng" |
| Nhật ký | Ghi nhật ký | BR-19 | Ghi đủ người, hành động, đối tượng; người thực hiện rỗng vẫn ghi được, không ném lỗi |
| Chatbot | Bảng giá | – | Khách hỏi gói tập: trả về gói "1 tháng" |
| Chatbot | Hội viên tra cứu gói | BR-22 | "HV0001 0900000001" trả gói của HV0001; sai SĐT: "không khớp"; chỉ có mã: yêu cầu nhập đủ mã và SĐT, không lộ hạn gói |
| Chatbot | Không lộ dữ liệu nội bộ | BR-22 | Tra cứu theo tên không trả mã hội viên; hỏi doanh thu: "chưa hiểu" |
| Chatbot | Không gửi dữ liệu cá nhân cho AI | BR-22 | Có GEMINI_API_KEY (giả lập API): câu có mã HV/SĐT không gọi API; nội dung gửi API không chứa mã HV, SĐT, tên hội viên |
| Chatbot | Ngoài phạm vi | – | "thời tiết hôm nay": "chưa hiểu" kèm câu hỏi gợi ý |
| Doanh thu | Phân bổ theo ngày, theo buổi | BR-30 | Gói 600.000 đ/30 ngày: 20.000 đ/ngày; gói PT 1.000.000 đ/3 buổi: 333.333 đ sau buổi đầu; tổng các kỳ đúng bằng thành tiền khi chia lẻ |
| Doanh thu | Bảo lưu, hủy phiếu, còn nợ, PT hết hạn | BR-30 | Ngày bảo lưu không phân bổ; hủy phiếu thì đối chiếu vẫn khớp; dùng 300.000 đ mới trả 100.000 đ: 200.000 đ đã dùng chưa thu; PT hết hạn: số dư về 0 |
| Lương | Khóa sau khi duyệt | BR-16, BR-04a | Tính lại kỳ đã duyệt bị từ chối; hủy phiếu thu có hoa hồng thuộc kỳ đã duyệt bị từ chối |
| Cổng hội viên | Kích hoạt, đăng nhập, cấp lại mã, khóa (7 ca) | BR-28, BR-26 | Mã dùng một lần, hết hạn sau 48 giờ; cấp lại hoặc khóa thì mật khẩu, phiên, mã QR cũ hết dùng; token hội viên và nhân viên không dùng lẫn; không lộ tên người đặt khác |
| Cổng hội viên | Mã QR (3 ca) | BR-31, BR-07, BR-08 | Hết hạn đúng giây thứ 60; sửa bất kỳ chữ số nào trong 40 chữ số đều bị từ chối; quét lần hai khi chưa check-out bị từ chối |
| Cổng hội viên | Tự đặt, hủy lớp (3 ca) | BR-32, BR-10 | Quá 7 ngày, đã bắt đầu, chồng giờ: từ chối; hủy khi còn đúng 2 giờ: được, muộn hơn: từ chối; hủy chỗ người khác: "Không tìm thấy" |
| Giữ chân | Tỷ lệ gia hạn | BR-29 | 5 người đến hạn tháng 10: mua sớm và mua ngày chờ thứ 15 là gia hạn; ngày thứ 16, gói đã hủy, không mua là không gia hạn: 2/5 = 40% |
| Giữ chân | Thời gian chờ, mốc hiệu lực tham số | BR-29 | Gói hết 31/05: ngày 15/06 "Đang chờ", ngày 16/06 "Không gia hạn"; đổi tham số từ 01/12 không đổi số liệu tháng 10 |
| Giữ chân | Mức nguy cơ | BR-29 | Nghỉ 6 ngày: không; 7 và 13 ngày: trung bình; 14 ngày: cao; tần suất giảm đúng 50%: trung bình |
| Giữ chân | Không báo nhầm | BR-29 | Người mới, đang bảo lưu, vừa hết bảo lưu, có buổi PT gần đây: không vào danh sách |
| Lịch PT | Lịch cố định (11 ca) | BR-33, BR-01, BR-18, BR-27 | Gói 6 buổi, 2 thứ: sinh đúng 6 buổi; HLV vướng 1 ngày: báo ngày đó, dời sang ngày sau; khung không đủ chỗ: không bán; đổi khung giữa khóa: buổi đã tập và buổi trong 12 giờ tới giữ nguyên; bảo lưu 7 ngày: các buổi tự dời |
| Đăng ký trực tuyến | Khách gửi (7 ca), lễ tân duyệt (4 ca) | BR-36 | Thiếu đồng ý bị từ chối; nhập sai nhiều chỗ báo đủ; số trùng không lộ cho khách, không lập hồ sơ thứ hai; duyệt lỗi thì không tạo gì; từ chối xóa dữ liệu cá nhân và mật khẩu; duyệt xong đăng nhập được bằng mật khẩu đã đặt; cùng số gửi hai mật khẩu khác nhau thì cấp mã |
| Phiếu giả định | Báo cáo, thay bằng tiền thật (2 ca) | BR-37, BR-17, BR-30 | Phiếu giả định 600.000 đ: doanh thu không đổi, báo riêng 600.000 đ; hủy rồi thu tiền mặt: doanh thu tăng 600.000 đ |
| Đăng ký trực tuyến | Khách cũ thêm gói (5 ca) | BR-36 | Gói vào hồ sơ đang có, đăng ký ở trạng thái đã duyệt; gói cùng quyền nối tiếp; mật khẩu cũ giữ nguyên, mật khẩu gửi kèm không đăng nhập được; hồ sơ khác với hồ sơ lễ tân đã thấy thì không duyệt |
| Đăng ký trực tuyến | Nhiều gói (3 ca) | BR-36, BR-38 | Tập tự do + Yoga + PT: ba đăng ký, ba phiếu giả định, hết nợ; hai gói trùng quyền hoặc hai gói PT bị từ chối; gói sau lỗi thì gói trước cũng không được lập |
| Quyền của gói | Đặt lớp, bán trước khi đổi quyền, check-in, mô tả, nâng cấp CSDL (6 ca) | BR-38, BR-07, BR-10 | Gói Yoga đặt được Yoga, không đặt được Kickboxing; nâng cấp CSDL có dữ liệu: đăng ký cũ giữ quyền mọi lớp, không mất bản ghi |
| Đánh giá buổi tập | Gửi (5 ca), xem kết quả (2 ca) | BR-40, BR-25 | Vắng, chưa điểm danh, buổi của người khác: từ chối; cách đúng 7 ngày: gửi được, 8 ngày: không; gửi lại là sửa phiếu cũ; HLV có 1 người chấm 2 lần: chưa hiện điểm, đủ 3 người: hiện, không kèm tên |
| Khách tiềm năng | Thêm, trùng số, ghi kết quả gọi, không mua, phạm vi sale, lập gói, số đã có hồ sơ, bán thẳng, Việc hôm nay (9 ca) | BR-41, BR-12, BR-24, BR-25 | Hoa hồng về người phụ trách; không mua thì xóa hết tên, số, ghi chú; lỗi giữa chừng không tạo hội viên |
| Lịch PT | Vắng, báo nghỉ (4 ca) | BR-35, BR-30 | Báo đúng 12 giờ trước: không trừ, có buổi bù; trễ hơn: từ chối; vắng: trừ 1 buổi, hoa hồng 300.000 × 40% = 120.000 đ, tham số 0.5 thì 60.000 đ; tắt trừ buổi: gói giữ nguyên |
| Lịch PT | Yêu cầu lịch tập (3 ca) | BR-34, BR-25 | Đủ vòng gửi, đề nghị, gửi lại, đồng ý; đồng ý phương án cũ bị từ chối; hội viên khác không đọc, không thao tác được |
| Báo lỗi form | Thiếu ô, ô để trống, schema thiếu câu báo lỗi (3 ca) | GYM-TK-04 mục 6.3 | Thiếu hẳn ô: báo tải lại trang; để trống: báo đúng ô; không trường hợp nào ra tiếng Anh |

## 2. Kiểm thử chức năng end-to-end

Phương pháp: kiểm thử hộp đen end-to-end tự động bằng playwright-core điều khiển Google Chrome, chạy trên bản build production (`npm run build && npm start`) với dữ liệu mẫu vừa seed. Mã nguồn: `tests/e2e.mjs`, lệnh `npm run test:e2e`.

Môi trường lần chạy: Node.js 22, Next.js 16.5.3, SQLite, Chrome; ngày 20/12/2026. **Kết quả: 25/25 đạt** (24 kịch bản, TC22 có hai ý kiểm tra).

| Mã | Kịch bản | Quy tắc / UC | Kết quả mong đợi | KQ |
|---|---|---|---|---|
| TC01 | Đăng nhập sai mật khẩu | UC01, NFR-03 | Từ chối, báo "Sai tên đăng nhập hoặc mật khẩu" | Đạt |
| TC02 | Lễ tân thêm hội viên mới | UC02, FR-01.1 | Tạo hội viên, mã tự sinh HVxxxx, chuyển sang trang chi tiết | Đạt |
| TC03 | Thêm hội viên trùng số điện thoại | FR-01.1 | Báo dữ liệu bị trùng, không tạo bản ghi | Đạt |
| TC04 | Check-in hội viên chưa có gói | UC07, BR-07 | Từ chối, báo không có gói còn hiệu lực | Đạt |
| TC05 | Đăng ký gói với giảm giá 200.000/600.000 đ (33%) | UC04, BR-03 | Từ chối, báo giảm giá tối đa 20% | Đạt |
| TC06 | Đăng ký Gói 1 tháng, thu trước 300.000 đ | UC04, BR-01, BR-04, BR-12 | Tạo đăng ký + phiếu thu, còn nợ 300.000 đ, sinh hoa hồng sale | Đạt |
| TC07 | Lập phiếu thu 400.000 đ khi còn nợ 300.000 đ | UC05, BR-04 | Từ chối, báo vượt công nợ | Đạt |
| TC08 | Check-in hội viên còn nợ | UC07, BR-08 | Cho vào, hiển thị cảnh báo "Còn nợ 300.000 đ" | Đạt |
| TC09 | Check-in lần hai khi chưa check-out | BR-08 | Từ chối, báo đã check-in | Đạt |
| TC10 | Thu nốt 300.000 đ | UC05 | Còn nợ 0 đ | Đạt |
| TC11 | Lễ tân truy cập /payroll | Ma trận quyền GYM-TK-04 | Bị chuyển về dashboard kèm thông báo không có quyền | Đạt |
| TC12 | Kế toán hủy phiếu thu, nhập lý do | BR-04a | Phiếu chuyển "Đã hủy", hiển thị lý do, công nợ tăng lại 300.000 đ, hoa hồng sale bị gỡ | Đạt |
| TC13 | Kế toán tính bảng lương kỳ hiện tại | UC14, BR-15 | Tạo bảng lương DRAFT | Đạt |
| TC14 | HLV xác nhận buổi PT hoàn thành | UC10, BR-11 | Buổi chuyển DONE, tăng số buổi đã dùng, sinh hoa hồng PT; có báo kết quả; buổi chưa tới giờ không có nút Hoàn thành | Đạt |
| TC15 | HLV truy cập /reports | Ma trận quyền | Bị chặn | Đạt |
| TC16 | HLV xem hoa hồng | FR-08.3 | Chỉ thấy hoa hồng của chính mình | Đạt |
| TC17 | Quản lý duyệt bảng lương | UC14, BR-16 | Trạng thái "Đã duyệt" | Đạt |
| TC18 | Kế toán tính lại bảng lương đã duyệt | BR-16 | Từ chối, báo bảng lương đã duyệt | Đạt |
| TC19 | Hủy phiếu thu có hoa hồng thuộc kỳ lương đã duyệt | BR-04a | Từ chối, báo kỳ lương đã duyệt | Đạt |
| TC20 | Lễ tân bảo lưu gói 6 ngày rồi 7 ngày từ ngày mai | BR-18 | 6 ngày bị từ chối (tối thiểu 7); 7 ngày: thành công, ngày kết thúc gói lùi 7 ngày | Đạt |
| TC21 | In phiếu thu đã hủy ở TC12 | BR-20, SC20 | Phiếu A5 có "PHIẾU THU", số tiền bằng chữ "Ba trăm nghìn đồng", dấu "ĐÃ HỦY" | Đạt |
| TC22 | Quản lý xem nhật ký; kế toán mở /audit | BR-19, SC21 | Có dòng đăng nhập sai (TC01), hủy phiếu thu (TC12), bảo lưu (TC20); kế toán bị chặn | Đạt |
| TC23 | Nhân viên kinh doanh xem đăng ký, mở /payments | BR-21 | Chỉ thấy đăng ký do mình bán; Phiếu thu bị chặn | Đạt |
| TC24 | Khách chưa đăng nhập mở `/tu-van`, hỏi "Bảng giá gói tập", rồi nhập "HV0001 0900000000"; sau đó mở `/dashboard` | BR-22, SC22 | Trả bảng giá có "Gói 1 tháng"; mã/SĐT sai trả "không khớp"; `/dashboard` chuyển về đăng nhập | Đạt |
| TC29 | Lễ tân cấp mã; hội viên kích hoạt trên khung điện thoại rồi mở `/dashboard` | UC22, BR-28 | Vào được cổng; trang nhân viên chuyển về đăng nhập | Đạt |
| TC29b | Lễ tân quét mã QR đã sửa một chữ số, rồi quét mã đúng | UC23, BR-31 | Mã sửa bị từ chối; mã đúng: "Mời vào", cổng hiện giờ check-in | Đạt |
| TC29c | Hội viên tự đặt lớp, xem lịch sắp tới, rồi hủy | UC24, BR-32 | Lớp thuộc gói hiện trong lịch, hủy thành công; lớp ngoài gói không có nút đặt (BR-38) | Đạt |
| TC29d | Lễ tân khóa cổng khi hội viên đang mở phiên | BR-28 | Hội viên bị chuyển về trang đăng nhập ở lần tải trang kế tiếp | Đạt |
| TC30 | Quản lý mở Báo cáo, vào Giữ chân hội viên | BR-29, SC18b | Có tỷ lệ gia hạn; danh sách nguy cơ xếp mức cao trước; lễ tân bị chặn | Đạt |
| TC31 | Kế toán mở báo cáo doanh thu chưa thực hiện từ trang Báo cáo; lễ tân mở cùng địa chỉ | BR-30, SC18c | Nhãn đối chiếu "Khớp"; thực thu trong kỳ bằng số của báo cáo BR-17; lễ tân bị chặn | Đạt |
| TC32 | Lễ tân bán gói PT 12 buổi, khung Thứ 2, 4, 6 lúc 13:00 | UC25, BR-33 | Gợi ý HLV rảnh; sinh đủ 12 buổi | Đạt |
| TC33 | Hội viên xin 14:00, lễ tân đề nghị 12:00, hội viên đồng ý | UC26, BR-34 | Các buổi chưa tập chuyển sang 12:00 | Đạt |
| TC33b | Hội viên báo nghỉ buổi cuối | UC27, BR-35 | Không trừ buổi, có buổi bù | Đạt |
| TC34 | Khách chưa đăng nhập gửi đăng ký ba gói bằng số mới, rồi bằng số của một hội viên; mở `/duyet-dang-ky` | UC28, BR-36 | Hai câu trả lời giống hệt nhau; trang duyệt chuyển về đăng nhập | Đạt |
| TC35 | Lễ tân duyệt đăng ký Gói 1 tháng + Yoga 1 tháng + PT 12 buổi | UC29, BR-36, BR-37 | Tạo hồ sơ, ba gói hiệu lực, còn nợ 0 đ, xếp 12 buổi; ba phiếu 4.700.000 đ; phiếu in có dấu "GIẢ ĐỊNH", không vào tổng thực thu | Đạt |
| TC35b | Khách đăng nhập cổng ngay sau khi duyệt bằng mật khẩu đặt lúc đăng ký | UC29, BR-36, BR-28 | Vào được cổng, thấy đủ ba gói; lễ tân có tin nhắn soạn sẵn gửi khách, không chứa mật khẩu | Đạt |
| TC35c | Khách vừa được duyệt mở trang chính của cổng, bấm nút "Đặt lớp" | UC22, SC26 | Lời chào "anh/chị đã là hội viên", đủ ba gói kèm ngày hết hạn; nút chức năng nằm trên "Thẻ vào phòng tập" có ghi "Chỉ dùng khi đến quầy lễ tân" | Đạt |
| TC36 | Lễ tân mở hồ sơ hội viên trên khung máy tính bảng dọc 800 × 1280, bấm nút quay lại | NFR giao diện, GYM-TK-04 mục 6 | Thanh trên cùng có tên, vai trò; thanh vị trí ghi "Hội viên / Hồ sơ hội viên"; tên tab là tên hội viên; quay lại về danh sách | Đạt |
| TC36b | Tab khác đăng nhập tài khoản Quản lý | GYM-TK-04 mục 6 | Tab đang mở tự đổi sang tên và vai trò mới | Đạt |
| TC37 | Lễ tân và Quản lý đăng nhập | GYM-TK-04 mục 6.1 | Lễ tân thấy việc của mình, không có doanh thu và Tham số; Quản lý có nhóm Thiết lập và số liệu | Đạt |
| TC37b | Thêm hội viên, đăng ký gói thu trước 100.000 đ, thu nốt, cấp mã cổng | GYM-TK-04 mục 6.2 | Mỗi bước hiện đúng bước kế; tin nhắn gửi khách có đường dẫn kích hoạt | Đạt |
| TC38 | Trang `/dang-ky` thiếu hai ô mật khẩu như trang mở từ trước lần nâng cấp, bấm "Gửi đăng ký" | GYM-TK-04 mục 6.3 | Báo tiếng Việt trang là bản cũ, có nút tải lại, không có câu tiếng Anh | Đạt |
| TC38b | Bấm "Tải lại trang" | GYM-TK-04 mục 6.3 | Giữ họ tên, số điện thoại, gói, giờ tập, ghi chú; không giữ mật khẩu và ô đồng ý | Đạt |
| TC38c | Gửi với số điện thoại 9 chữ số | BR-36 | Báo "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0" | Đạt |
| TC39 | Khách ở TC35 gửi thêm Gói 6 tháng + Kickboxing với tên gõ khác; lễ tân bấm duyệt | UC29, BR-36 | Báo hai tên khác nhau; thêm hai gói vào hồ sơ cũ, Gói 6 tháng nối tiếp; vẫn một hồ sơ; mật khẩu giữ nguyên | Đạt |
| TC39b | Gửi `/dang-ky` khi nhập sai và để trống sáu chỗ | UC28, BR-36 | Báo đủ sáu lỗi trong một lần bấm | Đạt |
| TC39c | Hội viên có gói cũ học được mọi lớp gửi thêm Gói 6 tháng + Kickboxing; lễ tân mở trang duyệt | UC29, BR-36, BR-38 | Kickboxing tự bỏ tích kèm lý do, Gói 6 tháng vẫn tích; bỏ hết gói thì hiện việc cần làm; tích lại Kickboxing thì ghi ngày nối tiếp | Đạt |
| TC41 | Nhân viên kinh doanh, HLV mở thẳng địa chỉ chi tiết kỳ lương | BR-21, BR-25 | Chỉ thấy một dòng lương của mình, không có dòng tổng | Đạt |
| TC41b | Lễ tân gõ tên vào ô check-in | GYM-TK-04 mục 6.4 | Báo không tìm thấy, có nút dẫn sang danh sách hội viên đã tìm theo tên | Đạt |
| TC41c | Gõ tên không dấu khi chọn hội viên | GYM-TK-04 mục 6.4 | Còn một người khớp thì chọn sẵn | Đạt |
| TC41d | Bấm Hủy lớp rồi chọn Không | GYM-TK-04 mục 6.4 | Lớp còn nguyên; lớp chưa tới giờ không có nút Kết thúc lớp | Đạt |
| TC41e | Quản lý đổi địa chỉ phòng gym ở Tham số | GYM-TK-06 | Đổi ngay tại dòng; giá trị cũ còn xem được; trang ghi tiếng Việt | Đạt |
| TC41f | Mở địa chỉ không tồn tại | GYM-TK-04 mục 6.4 | Báo tiếng Việt, có lối về | Đạt |
| TC42 | Quản lý đổi thưởng chuyên cần từ 01/01 năm sau; nhập tỷ lệ 0.05 | GYM-TK-06 | 500.000 hiểu là năm trăm nghìn, hiện \"Sắp áp dụng\", giá trị hiện tại giữ nguyên; 0.05 bị nhắc nhập theo phần trăm | Đạt |
| TC43 | Lễ tân bấm Lập phiếu thu, tìm khách còn nợ, thu tiền | UC05, BR-04 | Thu vượt nợ bị chặn; thu đúng thì mở phiếu in, nợ giảm đúng số đã thu | Đạt |
| TC43b | Tìm khách không còn nợ, khách có phiếu giả định | UC05, BR-37 | Chỉ sang Đăng ký gói; phiếu giả định thì nhắc hủy trước | Đạt |
| TC44 | Hội viên gửi góp ý trên cổng; Quản lý mở Việc hôm nay; Lễ tân trả lời | UC30, BR-39 | Quản lý thấy tin chưa trả lời; trả lời xong tin rời danh sách chờ | Đạt |
| TC44b | Hội viên mở trang chính, bấm xem trả lời | UC30, BR-39 | Trang chính báo có trả lời, đọc xong thì hết báo; không lộ tên nhân viên | Đạt |
| TC44c | Hội viên nhắn thêm "Cảm ơn ạ", lễ tân bấm "Không cần trả lời thêm" | UC30, BR-39 | Tin quay lại danh sách chờ rồi rời đi, không cần trả lời | Đạt |
| TC45 | Hội viên mở "Đánh giá buổi tập", bấm gửi khi chưa chấm, rồi chấm 4 sao buổi tập, 2 sao người dạy | UC31, BR-40 | Nhắc mục còn thiếu; gửi xong buổi chuyển sang "Đã đánh giá" | Đạt |
| TC45b | Quản lý mở Đánh giá, chỉ xem điểm thấp | UC31, BR-40 | Thấy phiếu vừa gửi, kèm mã hội viên và người dạy | Đạt |
| TC45c | HLV và lễ tân mở Đánh giá | UC31, BR-40, BR-25 | HLV thấy điểm trung bình, không có mã hội viên; lễ tân bị chặn | Đạt |
| TC46 | sale1 thêm khách tiềm năng, quên rồi tích ô đồng ý, ghi Đồng ý mua | UC32, BR-41 | Bị chặn khi chưa tích; ghi xong chỉ sang lễ tân lập gói; Việc hôm nay có khách trễ hẹn | Đạt |
| TC46b | sale2 mở địa chỉ khách của sale1, rồi thêm trùng số | UC32, BR-41, BR-25 | Không tìm thấy trang; báo tên người đang phụ trách | Đạt |
| TC47 | Lễ tân bấm khách ở Việc hôm nay, thu 600.000 đồng, lưu | UC33, BR-41, BR-12 | Khách, gói, nhân viên tư vấn điền sẵn; sale1 có hoa hồng; khách chuyển Đã mua | Đạt |
| TC47b | sale1 ghi khách Không mua, lý do Giá cao | UC32, BR-41 | Đóng, không còn họ tên và số điện thoại, còn lý do | Đạt |

Kiểm tra bổ sung: `npm run build` không lỗi kiểu (TypeScript strict), `eslint` không cảnh báo; 17 trang chính tải mã 200, không lỗi JavaScript phía trình duyệt; cài mới từ repo (`git clone` → `npm install` → `npm run setup` → `npm run build`) thành công.

Đo tải và thời gian phản hồi: xem GYM-DT-01 (`docs/do-tai/`).

Ảnh chụp màn hình các chức năng: thư mục `screenshots/` đi kèm bộ tài liệu (SC01–SC19).
