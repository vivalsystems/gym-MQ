---
ma_tai_lieu: GYM-TK-02
ten: Mô hình use case
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-02. Mô hình use case

## 1. Danh sách use case

| Mã | Use case | Tác nhân chính | Phân hệ |
|---|---|---|---|
| UC01 | Đăng nhập / đăng xuất | Tất cả | M10 |
| UC02 | Quản lý hội viên | Lễ tân, Quản lý | M01 |
| UC03 | Quản lý gói tập | Quản lý | M02 |
| UC04 | Đăng ký gói cho hội viên | Lễ tân, Quản lý | M03 |
| UC05 | Lập phiếu thu | Lễ tân, Kế toán | M04 |
| UC06 | Theo dõi công nợ | Kế toán, Quản lý | M04 |
| UC07 | Check-in hội viên | Lễ tân | M05 |
| UC08 | Quản lý lịch lớp | Quản lý | M06 |
| UC09 | Đặt chỗ lớp và điểm danh | Lễ tân, HLV | M06 |
| UC10 | Đặt lịch và xác nhận buổi PT | Lễ tân, HLV | M06 |
| UC11 | Quản lý nhân viên và tài khoản | Quản lý | M07 |
| UC12 | Chấm công | Kế toán, Quản lý | M07 |
| UC13 | Xem hoa hồng | Kế toán, HLV (của mình) | M08 |
| UC14 | Lập và duyệt bảng lương | Kế toán (lập), Quản lý (duyệt) | M08 |
| UC15 | Xem dashboard và báo cáo | Quản lý, Kế toán | M09 |
| UC16 | Quản lý bảng tham số | Quản lý | M10 |
| UC17 | Bảo lưu gói | Lễ tân, Quản lý | M03 |
| UC18 | In phiếu thu | Lễ tân, Kế toán, Quản lý | M04 |
| UC19 | Xem nhật ký thao tác | Quản lý | M10 |
| UC20 | Hỏi đáp chatbot tư vấn | Khách hàng (chưa là hội viên hoặc hội viên), không cần đăng nhập | M10 |
| UC22 | Kích hoạt và sử dụng cổng hội viên | Hội viên; Lễ tân (cấp mã, khóa) | M12 |
| UC23 | Check-in bằng mã QR | Hội viên, Lễ tân | M05, M12 |
| UC24 | Tự đặt và hủy chỗ lớp | Hội viên | M12 |
| UC25 | Lập và đổi lịch PT cố định | Lễ tân, Quản lý | M06 |
| UC26 | Thương lượng yêu cầu lịch tập | Hội viên, Lễ tân | M06, M12 |
| UC27 | Báo nghỉ buổi PT | Hội viên, Lễ tân, HLV | M06, M12 |
| UC28 | Đăng ký hội viên trực tuyến | Khách hàng, không cần đăng nhập | M12 |
| UC29 | Duyệt đăng ký trực tuyến | Lễ tân, Quản lý | M01, M03, M04 |
| UC30 | Liên hệ phòng gym | Hội viên, Lễ tân, Quản lý | M12 |
| UC32 | Chăm khách tiềm năng | Nhân viên kinh doanh, Lễ tân, Quản lý | M03 |
| UC33 | Lập gói từ khách tiềm năng | Lễ tân, Quản lý | M03 |

## 2. Sơ đồ use case tổng quát

```mermaid
flowchart LR
  QL([Quản lý]):::actor
  LT([Lễ tân]):::actor
  HLV([HLV / PT]):::actor
  KT([Kế toán]):::actor
  SL([Nhân viên kinh doanh]):::actor
  KH([Khách hàng]):::actor
  HV([Hội viên]):::actor

  subgraph GymApp
    UC01((UC01 Đăng nhập))
    UC02((UC02 Hội viên))
    UC03((UC03 Gói tập))
    UC04((UC04 Đăng ký gói))
    UC05((UC05 Phiếu thu))
    UC06((UC06 Công nợ))
    UC07((UC07 Check-in))
    UC08((UC08 Lịch lớp))
    UC09((UC09 Đặt chỗ, điểm danh))
    UC10((UC10 Buổi PT))
    UC11((UC11 Nhân viên))
    UC12((UC12 Chấm công))
    UC13((UC13 Hoa hồng))
    UC14((UC14 Bảng lương))
    UC15((UC15 Báo cáo))
    UC16((UC16 Tham số))
    UC17((UC17 Bảo lưu gói))
    UC18((UC18 In phiếu thu))
    UC19((UC19 Nhật ký))
    UC20((UC20 Chatbot tư vấn))
    UC22((UC22 Cổng hội viên))
    UC23((UC23 Check-in QR))
    UC24((UC24 Tự đặt lớp))
    UC25((UC25 Lịch PT cố định))
    UC26((UC26 Yêu cầu lịch tập))
    UC27((UC27 Báo nghỉ buổi PT))
    UC28((UC28 Đăng ký trực tuyến))
    UC29((UC29 Duyệt đăng ký))
    UC30((UC30 Liên hệ phòng gym))
  end

  LT --- UC01 & UC02 & UC04 & UC05 & UC07 & UC09 & UC10 & UC17 & UC18 & UC22 & UC23 & UC25 & UC26 & UC27 & UC29 & UC30
  HLV --- UC01 & UC09 & UC10 & UC13 & UC27
  KT --- UC01 & UC05 & UC06 & UC12 & UC13 & UC14 & UC15 & UC18
  SL --- UC01 & UC13
  QL --- UC01 & UC02 & UC03 & UC04 & UC06 & UC08 & UC11 & UC12 & UC14 & UC15 & UC16 & UC17 & UC18 & UC19 & UC25 & UC29 & UC30
  KH --- UC20 & UC28
  HV --- UC22 & UC23 & UC24 & UC26 & UC27 & UC30
  classDef actor fill:#fff,stroke:#333
```

Quan hệ include: UC04 «include» UC05 (thu tiền ngay khi đăng ký, tùy chọn); UC05 «include» sinh hoa hồng sale; UC10 (xác nhận hoàn thành) «include» sinh hoa hồng PT; UC14 «include» tổng hợp chấm công và hoa hồng.

## 3. Đặc tả use case chính

### UC04. Đăng ký gói cho hội viên
- **Tác nhân:** Lễ tân, Quản lý. **Tiền điều kiện:** đã đăng nhập; hội viên ACTIVE; gói đang bán.
- **Luồng chính:**
  1. Người dùng chọn hội viên, gói tập, ngày bắt đầu (mặc định hôm nay).
  2. Hệ thống hiển thị giá niêm yết, ngày kết thúc dự kiến, số buổi (gói PT).
  3. Người dùng nhập giảm giá, chọn nhân viên sale, chọn PT (bắt buộc với gói PT), nhập số tiền thu ngay (có thể 0).
  4. Hệ thống kiểm tra (BR-03, BR-04), tạo đăng ký mã `DK…`; nếu số tiền thu > 0 thì tạo phiếu thu và hoa hồng sale trong cùng transaction.
  5. Chuyển đến trang chi tiết đăng ký.
- **Luồng thay thế:** 4a. Giảm giá vượt mức cho phép → báo lỗi, giữ dữ liệu đã nhập. 4b. Số tiền thu > thành tiền → báo lỗi.
- **Hậu điều kiện:** đăng ký ACTIVE; công nợ = thành tiền − đã thu.

### UC05. Lập phiếu thu
- **Tiền điều kiện:** đăng ký không ở trạng thái CANCELLED, còn nợ > 0.
- **Mở từ:** nút "Lập phiếu thu" ở trang Phiếu thu (tìm khách, chọn gói còn nợ), hoặc trang chi tiết đăng ký.
- **Luồng chính:** chọn đăng ký → nhập số tiền, phương thức, ghi chú → hệ thống kiểm tra số tiền ≤ còn nợ → tạo phiếu thu `PT…` và bản ghi hoa hồng sale (nếu đăng ký có nhân viên sale) trong một transaction.
- **Hậu điều kiện:** công nợ giảm tương ứng; doanh thu thực thu tăng trong kỳ của ngày thu. Lập từ trang Phiếu thu thì app mở ngay phiếu để in (UC18).
- **Luồng thay thế:** khách không còn nợ → chỉ sang Đăng ký gói (UC04); khách có phiếu giả định → nhắc hủy phiếu giả định trước (BR-37).

### UC07. Check-in hội viên
- **Luồng chính:**
  1. Lễ tân nhập mã hội viên hoặc số điện thoại.
  2. Hệ thống tìm đăng ký hợp lệ theo BR-07.
  3. Hệ thống ghi lượt check-in, hiển thị ảnh tóm tắt: tên, gói, ngày hết hạn, số buổi PT còn lại, cảnh báo (còn nợ, còn ≤ N ngày hết hạn).
- **Luồng thay thế:** 2a. Không có đăng ký hợp lệ → từ chối, gợi ý gia hạn. 2b. Hội viên đang có lượt check-in chưa check-out trong ngày → báo đã check-in.

### UC10. Đặt lịch và xác nhận buổi PT
- **Luồng chính (đặt lịch):** chọn đăng ký gói PT còn buổi → chọn thời gian, thời lượng → hệ thống kiểm tra HLV không trùng lịch (BR-09) → tạo buổi SCHEDULED.
- **Luồng chính (xác nhận):** HLV/lễ tân chọn buổi → "Hoàn thành" → hệ thống tăng số buổi đã dùng, sinh hoa hồng PT (BR-11), nếu hết buổi thì đăng ký chuyển EXPIRED. Phòng gym hủy hoặc hội viên báo nghỉ trước hạn thì không trừ buổi; vắng không báo trước thì trừ theo tham số (BR-35).

### UC14. Lập và duyệt bảng lương
- **Luồng chính:** Kế toán chọn kỳ YYYY-MM → hệ thống lấy tham số hiệu lực tại ngày cuối kỳ, tổng hợp chấm công và hoa hồng từng nhân viên đang làm việc → tạo bảng lương DRAFT. Kế toán có thể "Tính lại". Quản lý bấm "Duyệt" → APPROVED, khóa chỉnh sửa.
- **Ngoại lệ:** kỳ đã APPROVED → không cho tính lại.

### UC17. Bảo lưu gói
- **Tiền điều kiện:** đăng ký ở trạng thái ACTIVE hoặc FROZEN.
- **Luồng chính:** Lễ tân mở chi tiết đăng ký → nhập từ ngày, số ngày, lý do → hệ thống kiểm tra BR-18 (ngày bắt đầu, số ngày tối thiểu, tổng số ngày, số lần, không chồng kỳ, không còn buổi PT trong kỳ) → tạo kỳ bảo lưu, lùi ngày kết thúc gói. Trong kỳ, gói chuyển FROZEN.
- **Luồng thay thế:** hội viên quay lại sớm → "Kết thúc sớm" (kỳ đang diễn ra) hoặc "Hủy kỳ" (kỳ chưa bắt đầu) → trả lại số ngày chưa dùng.
- **Hậu điều kiện:** check-in và xếp PT bị chặn trong kỳ; ghi nhật ký FREEZE/UNFREEZE.

### UC18. In phiếu thu
- **Luồng chính:** từ chi tiết đăng ký bấm vào mã phiếu thu → hệ thống hiển thị phiếu A5 (tên, địa chỉ, điện thoại phòng gym lấy từ bảng tham số; số tiền bằng chữ) → bấm "In phiếu / Lưu PDF". Hệ thống ghi nhật ký PRINT.
- **Ghi chú:** phiếu thu là chứng từ nội bộ, không thay thế hóa đơn (BR-20).

### UC19. Xem nhật ký thao tác
- **Luồng chính:** Quản lý mở Nhật ký thao tác → lọc theo khoảng ngày, người thực hiện, hành động, đối tượng → xem danh sách có phân trang. Không có chức năng sửa/xóa nhật ký (BR-19).

### UC20. Hỏi đáp chatbot tư vấn
- **Tác nhân:** khách hàng (người đang tìm hiểu hoặc hội viên). Không cần tài khoản.
- **Luồng chính:** khách mở trang Tư vấn `/tu-van` (có liên kết ở trang đăng nhập) → hỏi về gói tập, giá, lịch lớp, giờ mở cửa, cách đăng ký → hệ thống trả lời từ dữ liệu công khai, kèm nhãn chế độ (AI hoặc Offline).
- **Luồng hội viên tra cứu gói:** hội viên nhập mã hội viên và số điện thoại trong một tin nhắn → nếu khớp cùng một hồ sơ, hệ thống trả gói còn hiệu lực, ngày hết hạn, số buổi PT còn lại, số tiền còn phải thanh toán của chính hội viên đó. Xử lý trên máy chủ phòng tập, không gửi AI (BR-22).
- **Luồng thay thế:** chỉ có mã hoặc chỉ có số điện thoại → yêu cầu nhập đủ cả hai; không khớp → "không khớp", không cho biết sai ở đâu; tra cứu quá 5 lần trong 15 phút từ một địa chỉ IP → tạm chặn; không hiểu câu hỏi → gợi ý câu hỏi mẫu; AI lỗi kết nối → trả lời ở chế độ offline kèm ghi chú.

### UC22. Kích hoạt và sử dụng cổng hội viên
- **Luồng chính:** Lễ tân mở hồ sơ hội viên, bấm "Cấp mã kích hoạt", đọc mã 8 chữ số cho hội viên → hội viên mở `/hoi-vien/kich-hoat`, nhập mã hội viên (hoặc số điện thoại), mã kích hoạt và mật khẩu mới → vào cổng, xem thẻ QR, gói, công nợ, phiếu thu, lịch.
- **Luồng thay thế:** quên mật khẩu hoặc mất điện thoại → lễ tân cấp lại mã, mật khẩu cũ và mọi phiên đang mở hết hiệu lực; mã sai hoặc hết hạn → báo chung, không nói sai ở đâu; sai quá số lần → tạm khóa (BR-26); lễ tân khóa cổng → hội viên bị đăng xuất ngay.

### UC23. Check-in bằng mã QR
- **Tiền điều kiện:** hội viên đã đăng nhập cổng, có gói dùng được trong ngày.
- **Luồng chính:** hội viên mở Trang chính của cổng, phần "Thẻ vào phòng tập" → lễ tân quét bằng máy quét USB hoặc camera → hệ thống kiểm chữ ký, thời hạn, tài khoản cổng → tiếp tục như UC07 từ bước 2.
- **Luồng thay thế:** mã hết hạn (ảnh chụp cũ) → từ chối, đề nghị mở lại thẻ; mã bị sửa → "Mã QR không hợp lệ"; không quét được → lễ tân nhập mã hội viên như UC07.

### UC24. Tự đặt và hủy chỗ lớp
- **Luồng chính:** hội viên mở Đặt lớp → xem lớp trong số ngày được đặt trước, số chỗ còn → "Đặt chỗ" → hệ thống kiểm BR-10 và BR-32 → lớp hiện trong Lịch sắp tới.
- **Luồng thay thế:** hết chỗ, chồng giờ lớp đã đặt, gói không còn hiệu lực vào ngày học → từ chối kèm lý do; hủy sát giờ lớp → nút Hủy không hiện, hội viên gọi lễ tân.

### UC25. Lập và đổi lịch PT cố định
- **Luồng chính:** lễ tân bán gói PT (UC04), chọn các thứ, giờ, thời lượng → "Kiểm tra HLV rảnh" → hệ thống chỉ liệt kê HLV xếp được khung đó, kèm ngày vướng và giờ khác còn rảnh → chọn HLV, lưu → hệ thống sinh đủ số buổi (BR-33).
- **Đổi giữa khóa:** ở chi tiết đăng ký, chọn "Đổi khung giờ" → các buổi chưa tập chuyển sang khung mới.
- **Luồng thay thế:** khung giờ không đủ chỗ cho số buổi trong hạn gói → không lưu, đề nghị thêm thứ, đổi giờ hoặc HLV; một ngày cần tập giờ khác → "Dời" riêng buổi đó.

### UC26. Thương lượng yêu cầu lịch tập
- **Luồng chính:** hội viên mở Lịch PT trên cổng, chọn khung giờ, HLV, ghi chú → "Gửi yêu cầu" → lễ tân mở Yêu cầu lịch tập, xem HLV rảnh hay vướng → đồng ý, từ chối kèm lý do, hoặc đề nghị giờ khác → hội viên đồng ý hoặc gửi lại → bên được hỏi đồng ý thì lịch được xếp (BR-34).
- **Luồng thay thế:** phương án vừa bị sửa → báo tải lại; hội viên rút yêu cầu; gói bị hủy → yêu cầu tự đóng.

### UC27. Báo nghỉ buổi PT
- **Luồng chính:** hội viên bấm "Báo nghỉ" (hoặc nhân viên bấm "HV báo nghỉ") trước hạn → buổi hủy, không trừ, có buổi bù cuối lịch nếu gói có lịch cố định (BR-35).
- **Luồng thay thế:** quá hạn → nút không hiện; hội viên không đến thì HLV hoặc lễ tân ghi "Vắng", gói bị trừ một buổi.

### UC28. Đăng ký hội viên trực tuyến
- **Luồng chính:** khách mở `/dang-ky` (liên kết ở trang đăng nhập, trang tư vấn, cổng hội viên) → điền họ tên, số điện thoại, đặt mật khẩu, chọn một hoặc nhiều gói, các thứ và giờ muốn tập, tích ô đồng ý → "Gửi đăng ký" → hệ thống báo lễ tân sẽ gọi lại (BR-36).
- **Luồng thay thế:** thiếu thông tin hoặc chưa đồng ý → báo đủ các lỗi cùng lúc, giữ dữ liệu đã nhập; số đang chờ hoặc đã là hội viên → khách vẫn nhận cùng câu trả lời; gửi quá 10 lần trong 15 phút → tạm chặn.

### UC29. Duyệt đăng ký trực tuyến
- **Luồng chính:** lễ tân thấy số đăng ký chờ trên menu và Tổng quan → mở Đăng ký trực tuyến, gọi khách xác nhận → sửa danh sách gói, ngày bắt đầu, khung giờ, chọn HLV nếu là gói PT → "Duyệt, giả định đã thu đủ tiền" → hệ thống tạo hồ sơ, đăng ký gói, phiếu thu giả định, tài khoản cổng (BR-36, BR-37) → khách đăng nhập bằng số điện thoại và mật khẩu đã đặt.
- **Luồng thay thế:** đăng ký không có mật khẩu (gửi trước khi có ô này, hoặc cùng số gửi hai mật khẩu khác nhau) → hệ thống cấp mã kích hoạt, lễ tân đọc cho khách (UC22); số đã có hồ sơ → hệ thống hiện tên trong hồ sơ cạnh tên vừa gửi và ngày bắt đầu từng gói, lễ tân gọi xác nhận rồi bấm "Duyệt, thêm gói vào hồ sơ", mật khẩu cổng giữ nguyên; khách đổi ý → từ chối kèm lý do, thông tin cá nhân bị xóa; người khác vừa xử lý → báo đã được xử lý.

### UC30. Liên hệ phòng gym
- **Luồng chính:** hội viên mở "Liên hệ phòng gym" trên cổng, chọn loại việc, viết nội dung → "Gửi phòng gym" → tin hiện ở Việc hôm nay của Lễ tân và Quản lý kèm thời gian đã chờ → lễ tân mở Tin hội viên, xem gói khách đang dùng, trả lời → trang chính của hội viên báo có trả lời, hội viên mở xem (BR-39).
- **Luồng thay thế:** hội viên nhắn thêm vào tin cũ → tin quay lại danh sách chờ; tin nhắn thêm không cần đáp ("cảm ơn") → lễ tân bấm "Không cần trả lời thêm"; đồng nghiệp vừa trả lời hoặc hội viên vừa nhắn thêm → báo xem lại, nội dung đang soạn được giữ; đã có 5 tin chờ → mời nhắn thêm vào tin đã gửi.

### UC31. Đánh giá buổi tập và người dạy
- **Luồng chính:** hội viên mở "Đánh giá buổi tập" trên trang chính của cổng → chấm sao cho buổi tập và cho người dạy, viết nhận xét nếu muốn → "Gửi đánh giá" → quản lý mở Đánh giá, xem điểm theo người dạy, theo lớp và từng phiếu (BR-40).
- **Luồng thay thế:** quên chấm sao → báo mục còn thiếu; muốn sửa → sửa được trong hạn; quá hạn hoặc chưa được điểm danh → buổi không hiện; HLV mở Đánh giá → chỉ thấy điểm trung bình và nhận xét không ghi tên, khi đủ số hội viên tối thiểu.

### UC32. Chăm khách tiềm năng
- **Luồng chính:** nhân viên bấm "Thêm khách tiềm năng", nhập họ tên, số điện thoại, gói quan tâm, nhu cầu, ngày hẹn gọi, tích ô khách đồng ý → tới ngày hẹn, khách hiện ở Việc hôm nay của người phụ trách → gọi khách, ghi kết quả và ngày hẹn tiếp (BR-41).
- **Luồng thay thế:** số đang có người chăm → báo tên người phụ trách; khách không mua → ghi lý do, thông tin cá nhân bị xóa; nhân viên nghỉ việc → Quản lý chuyển khách cho người khác.

### UC33. Lập gói từ khách tiềm năng
- **Luồng chính:** khách đồng ý mua → hiện ở Việc hôm nay của Lễ tân → bấm tên khách, form đăng ký gói đã điền sẵn khách, gói, nhân viên tư vấn → nhập tiền thu, lưu → hệ thống tạo hồ sơ hội viên, đăng ký gói, phiếu thu, hoa hồng cho người phụ trách (BR-41, BR-12).
- **Luồng thay thế:** số đã có hồ sơ → gói vào hồ sơ đó, không tạo hồ sơ thứ hai; khách mua ngay tại quầy khi chưa ghi Đồng ý mua → Lễ tân mở khách, bấm "Khách mua ngay: lập gói"; khách vừa được đóng ở máy khác → báo, không tạo gì.
