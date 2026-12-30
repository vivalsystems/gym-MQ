---
ma_tai_lieu: GYM-TK-05
ten: Quy tắc nghiệp vụ và công thức tính
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-05. Quy tắc nghiệp vụ

Ký hiệu `[THAM_SO]` là tham số đọc từ bảng `Setting` theo ngày hiệu lực (GYM-TK-06). Mọi số tiền làm tròn đến đồng.

## 1. Đăng ký gói và công nợ

- **BR-01** `endDate = startDate + durationDays − 1` (tính theo ngày, gồm cả ngày bắt đầu).
- **BR-02** Gói PT: `sessionsTotal = Package.sessions`, `sessionsUsed` khởi tạo 0; bắt buộc chọn PT phụ trách.
- **BR-03** `finalAmount = listPrice − discount`, với `0 ≤ discount ≤ listPrice × [MAX_DISCOUNT_RATE]`.
- **BR-04** `Đã thu = Σ Payment.amount` (chỉ phiếu VALID); `Công nợ = finalAmount − Đã thu`. Mỗi phiếu thu: `0 < amount ≤ Công nợ hiện tại`.
- **BR-05** Trạng thái hiệu lực của đăng ký (đồng bộ mỗi khi tải danh sách/check-in):
  - CANCELLED: do người dùng hủy (chỉ khi chưa có phiếu thu).
  - EXPIRED: `endDate < hôm nay`, hoặc gói PT có `sessionsUsed ≥ sessionsTotal`.
  - ACTIVE: còn lại.
- **BR-06** "Sắp hết hạn": ACTIVE và `endDate − hôm nay ≤ [EXPIRY_WARNING_DAYS]` ngày.

- **BR-04a** Hủy phiếu thu: không xóa, chuyển `status = VOID`, bắt buộc nhập lý do, lưu `voidedAt`. Hoa hồng sale sinh từ phiếu đó bị xóa cùng transaction. Chỉ cho hủy khi bảng lương của kỳ chứa hoa hồng đó chưa APPROVED.

## 2. Check-in

- **BR-07** Hội viên được vào khi có ít nhất một đăng ký ACTIVE với `startDate ≤ hôm nay ≤ endDate` (gói MEMBERSHIP, hoặc gói PT còn buổi, vì gói PT bao gồm quyền vào phòng tập). Ưu tiên đăng ký có tập tự do, rồi `endDate` xa nhất. Gói chỉ có lớp nhóm (BR-38) vẫn vào được, kèm nhắc lễ tân.
- **BR-08** Không cho check-in lần hai trong ngày khi lượt trước chưa check-out. Còn nợ hoặc sắp hết hạn chỉ cảnh báo, không chặn.

## 3. Lịch lớp và PT

- **BR-09** Một HLV không được có hai buổi (lớp hoặc PT) chồng thời gian.
- **BR-10** Đặt chỗ lớp: số đặt chỗ BOOKED + ATTENDED < `capacity`; hội viên phải thỏa BR-07 tại ngày của buổi lớp bằng một gói có quyền học loại lớp đó (BR-38); không đặt trùng.
- **BR-11** Xác nhận buổi PT DONE (từ giờ bắt đầu buổi trở đi): đăng ký ACTIVE và `sessionsUsed < sessionsTotal`; tăng `sessionsUsed` thêm 1; sinh hoa hồng PT:

  `Đơn giá buổi = finalAmount ÷ sessionsTotal`
  `Hoa hồng PT = Đơn giá buổi × [PT_COMMISSION_RATE]` (tỷ lệ hiệu lực tại ngày buổi tập), kỳ = tháng của buổi tập.

## 4. Hoa hồng sale

- **BR-12** Mỗi phiếu thu của đăng ký có nhân viên sale sinh một bản ghi:

  `Hoa hồng sale = amount × [SALE_COMMISSION_RATE]` (tỷ lệ hiệu lực tại ngày thu), kỳ = tháng của ngày thu.

  Hoa hồng tính trên **tiền thực thu**, không tính trên giá trị hợp đồng, nên phần nợ chưa thu chưa phát sinh hoa hồng.

## 5. Chấm công

- **BR-13** `lateMinutes = max(0, checkIn − [WORK_START_TIME])`. Nếu `lateMinutes > [LATE_GRACE_MINUTES]` thì trạng thái LATE, ngược lại PRESENT. ABSENT và LEAVE nhập tay.
- **BR-14** Ngày công thực tế = số ngày PRESENT + số ngày LATE. (LEAVE là nghỉ không lương trong phạm vi đơn giản hóa.)

## 6. Lương đơn giản hóa

- **BR-15** Với mỗi nhân viên ACTIVE trong kỳ YYYY-MM, tham số lấy tại ngày cuối kỳ:

  | Khoản | Công thức |
  |---|---|
  | Lương theo ngày công | `baseSalary × min(workDays, [STANDARD_WORK_DAYS]) ÷ [STANDARD_WORK_DAYS]` |
  | Phụ cấp | `allowance` (cố định theo tháng) |
  | Hoa hồng sale | Σ Commission SALE của kỳ |
  | Hoa hồng PT | Σ Commission PT của kỳ |
  | Thưởng chuyên cần | `max(0, [ATTENDANCE_BONUS] − lateCount × [ATTENDANCE_BONUS_DEDUCT_PER_LATE])`, chỉ áp dụng khi tháng không có ngày ABSENT |
  | **Thực lĩnh** | Lương theo ngày công + Phụ cấp + HH sale + HH PT + Thưởng chuyên cần |

  Không phạt tiền, không trừ lương khi đi muộn: Bộ luật Lao động số 45/2019/QH14, Điều 127 khoản 2 cấm "phạt tiền, cắt lương thay việc xử lý kỷ luật lao động". Đi muộn chỉ làm giảm **thưởng chuyên cần**, là khoản thưởng do người sử dụng lao động quyết định theo quy chế thưởng (Điều 104).

  Ngày công tính lương bị chặn trên bởi ngày công chuẩn, nên lương theo ngày công không vượt lương cơ bản. Tháng có nhiều ngày làm việc hơn ngày công chuẩn (ví dụ 27 ngày thứ Hai đến thứ Bảy), phần vượt là làm thêm giờ, ngoài phạm vi MVP.

- **BR-16** Bảng lương DRAFT được tính lại (xóa dòng cũ, tính lại); APPROVED thì khóa.
- **Giới hạn:** chưa tính BHXH, BHYT, BHTN bắt buộc, thuế TNCN, đối chiếu lương tối thiểu vùng. Các khoản này nằm trong hướng phát triển và khi bổ sung cũng phải đặt tham số trong bảng `Setting`, không hardcode.

## 7. Doanh thu

- **BR-17** Doanh thu báo cáo là **doanh thu thực thu** (cơ sở tiền mặt): Σ Payment.amount theo `paidAt`. Giá trị hợp đồng ký mới (Σ finalAmount theo ngày tạo đăng ký) hiển thị riêng để so sánh. Phiếu thu giả định (BR-37) không tính vào.
- **BR-30 Doanh thu chưa thực hiện.** Báo cáo quản trị đứng cạnh BR-17, không thay thế. Tại ngày chốt D (cuối tháng; tháng hiện tại là hôm nay), với mỗi đăng ký chưa hủy:

  `Đã thực hiện = finalAmount × số ngày đã dùng ÷ durationDays` (gói thời hạn, không tính ngày bảo lưu)
  `Đã thực hiện = finalAmount × số buổi DONE hoặc vắng bị trừ (BR-35) ÷ sessionsTotal` (gói PT)
  `Chưa thực hiện = max(0, Đã thu − Đã thực hiện)`; `Đã dùng, chưa thu tiền = max(0, Đã thực hiện − Đã thu)`

  Từ ngày kết thúc gói, Đã thực hiện = finalAmount (buổi PT không dùng ghi nhận nốt). Làm tròn trên số lũy kế; doanh thu thực hiện của kỳ = lũy kế cuối kỳ − lũy kế đầu kỳ. Phiếu thu hủy bị loại ở mọi kỳ. Căn cứ và các trường hợp: ADR-013.

## 8. Bảo lưu gói, phiếu thu, nhật ký

- **BR-18 Bảo lưu gói.** Kỳ bảo lưu [từ ngày, đến ngày] tính cả hai đầu; khi tạo, ngày kết thúc gói lùi thêm đúng số ngày bảo lưu. Ràng buộc: bắt đầu từ hôm nay trở đi và trong thời hạn gói; mỗi lần ≥ `FREEZE_MIN_DAYS` ngày; tổng số ngày ≤ `FREEZE_MAX_DAYS`; số lần ≤ `FREEZE_MAX_TIMES`; không chồng kỳ khác; không còn buổi PT đã xếp trong kỳ (gói có lịch PT cố định thì các buổi trong kỳ tự dời, BR-33). Trong kỳ bảo lưu, gói ở trạng thái FROZEN: không check-in được, không xếp được buổi PT. Kết thúc sớm: kỳ chưa bắt đầu thì hủy và trả lại toàn bộ số ngày; kỳ đang diễn ra thì chốt đến hôm qua và trả lại số ngày chưa dùng (ngày kết thúc gói lùi lại tương ứng).
- **BR-19 Nhật ký thao tác.** Mọi thao tác ghi dữ liệu, đăng nhập, đăng nhập sai và in phiếu thu đều ghi một dòng `AuditLog` (người, vai trò, hành động, đối tượng, nội dung, IP). Nhật ký chỉ thêm, không có chức năng sửa/xóa; chỉ quản lý được xem. Lỗi ghi nhật ký không làm hỏng thao tác chính.
- **BR-20 Phiếu thu in.** Phiếu thu in (SC20) là **chứng từ nội bộ** xác nhận đã nhận tiền, ghi số tiền bằng số và bằng chữ, không thay thế hóa đơn. Việc xuất hóa đơn (nếu phòng gym phải xuất) làm trên phần mềm hóa đơn điện tử riêng, ngoài phạm vi đồ án; chúng tôi chưa đối chiếu mẫu phiếu này với mẫu chứng từ kế toán theo chế độ kế toán doanh nghiệp đang áp dụng.
- **BR-21 Phạm vi dữ liệu của nhân viên kinh doanh.** Vai trò SALES chỉ xem đăng ký gói do mình bán (theo `saleEmployeeId`), hoa hồng và phiếu lương của mình; không xem phiếu thu, công nợ toàn phòng, báo cáo doanh thu.
- **BR-22 Chatbot tư vấn và dữ liệu cá nhân.** Chatbot chỉ phục vụ khách hàng, chỉ đọc dữ liệu công khai (gói, giá, lịch lớp, giờ mở cửa) và gói của chính hội viên. Hội viên tra cứu phải nhập đúng cả mã hội viên lẫn số điện thoại của cùng một hồ sơ; tối đa 5 lần tra cứu mỗi 15 phút trên một IP. Câu hỏi có mã hội viên hoặc số điện thoại, và câu trả lời tra cứu gói, chỉ xử lý trên máy chủ phòng tập, không gửi sang dịch vụ AI bên ngoài; lịch sử hội thoại gửi AI đã lọc bỏ các lượt này. Nhân viên không dùng chatbot để tra dữ liệu khách.
- **BR-27 Đổi HLV dạy thay.** Quản lý/Lễ tân đổi HLV cho buổi lớp hoặc buổi PT đang lên lịch và chưa bắt đầu. Người dạy thay phải là HLV đang làm việc, không trùng lịch (BR-09); bắt buộc lý do; lưu HLV được xếp ban đầu, đổi về HLV ban đầu thì xóa dấu dạy thay. Hoa hồng buổi PT tính cho người dạy thực tế, gói PT vẫn thuộc HLV phụ trách. Chi tiết: ADR-010.
- **BR-28 Tài khoản cổng hội viên.** Lễ tân cấp mã kích hoạt 8 chữ số, dùng một lần, hết hạn sau `PORTAL_ACTIVATION_HOURS` giờ; hội viên tự đặt mật khẩu. Khách đăng ký trực tuyến đã tự đặt mật khẩu thì không cần mã (BR-36); mã dùng khi quên mật khẩu hoặc khi tạo hội viên tại quầy. Tài khoản và phiên của hội viên tách khỏi nhân viên; hội viên chỉ xem dữ liệu của chính mình. Cấp lại mã hoặc khóa cổng thì mật khẩu cũ (khi cấp lại) và mọi phiên đang mở hết hiệu lực ngay. Chống dò theo BR-26, đếm riêng với nhân viên. Chi tiết: ADR-011.
- **BR-29 Giữ chân hội viên.** Chỉ xét gói thời hạn, đăng ký chưa hủy.
  - `Tỷ lệ gia hạn tháng M = số hội viên đã gia hạn ÷ số hội viên có gói hết hạn trong tháng M`. Đã gia hạn khi có gói khác cùng nhóm (tập tự do, hoặc cùng loại lớp, BR-38) kết thúc muộn hơn và bắt đầu không quá `[RENEWAL_GRACE_DAYS]` ngày sau ngày hết hạn. Tháng còn người trong thời gian chờ ghi "tạm tính".
  - Nguy cơ cao: số ngày nghỉ ≥ `[RISK_ABSENT_DAYS_HIGH]`. Nguy cơ trung bình: số ngày nghỉ ≥ `[RISK_ABSENT_DAYS_MEDIUM]`, hoặc `tần suất gần đây ≤ tần suất trước đó × (1 − [RISK_DROP_RATE])`, với tần suất gần đây tính trên `[RISK_RECENT_DAYS]` ngày, tần suất trước đó trên tối đa `[RISK_BASELINE_DAYS]` ngày liền trước. Chỉ đếm ngày được quyền tập, không tính ngày bảo lưu. Chi tiết: ADR-012.
- **BR-31 Mã QR check-in.** Mã QR trên cổng có chữ ký, hết hạn sau `QR_TTL_SECONDS` giây; mã sai chữ ký, hết hạn, hoặc của tài khoản cổng đã khóa bị từ chối. Mã hợp lệ thì check-in theo đúng BR-07, BR-08.
- **BR-32 Hội viên tự đặt, tự hủy lớp.** Ngoài BR-10: lớp chưa bắt đầu và trong `SELF_BOOKING_DAYS_AHEAD` ngày tới; không chồng giờ với lớp khác đã đặt; tự hủy được khi còn ít nhất `SELF_CANCEL_HOURS` giờ trước giờ lớp. Lễ tân đặt hoặc hủy hộ không bị các điều kiện thêm này.
- **BR-33 Lịch PT cố định.** Khung giờ gồm các thứ trong tuần, giờ bắt đầu, thời lượng. Hệ thống sinh đủ `sessionsTotal − sessionsUsed` buổi trong hạn gói; ngày vướng (HLV hoặc hội viên có lịch khác, bảo lưu, buổi đã hủy) được báo riêng và dời sang ngày kế tiếp của khung. Bán gói kèm khung giờ phải xếp đủ số buổi. Đổi khung giữa khóa: buổi đã tập và buổi trong `[PT_ABSENCE_NOTICE_HOURS]` giờ tới giữ nguyên, các buổi chưa tập khác chuyển sang khung mới. Chi tiết: ADR-015.
- **BR-34 Yêu cầu lịch tập.** Hội viên có gói PT đang hiệu lực gửi khung giờ mong muốn trên cổng; lễ tân đồng ý, từ chối (bắt buộc lý do) hoặc đề nghị giờ khác; hội viên đồng ý hoặc gửi lại. Chỉ bên đang được hỏi mới đồng ý được, và phải đúng phương án mới nhất. Đồng ý thì lịch được xếp ngay theo BR-33. Mỗi gói tối đa một yêu cầu đang mở; mọi lượt trao đổi được lưu.
- **BR-35 Vắng buổi PT.** Hội viên báo nghỉ trước giờ tập ít nhất `[PT_ABSENCE_NOTICE_HOURS]` giờ: buổi hủy, không trừ. Vắng không báo trước: trừ một buổi nếu `[PT_NO_SHOW_CHARGE] = 1`, và `Hoa hồng PT = Đơn giá buổi × [PT_COMMISSION_RATE] × [PT_NO_SHOW_COMMISSION_SHARE]`. Tham số lấy tại ngày của buổi tập. Phòng gym hủy thì không trừ. Gói có lịch cố định thì buổi hủy tự có buổi bù cuối lịch.
- **BR-36 Đăng ký hội viên trực tuyến.** Khách điền họ tên, số điện thoại, mật khẩu cổng hội viên (tối thiểu 8 ký tự, chỉ lưu bản băm), một hoặc nhiều gói, giờ muốn tập trên trang công khai và phải tự tích ô đồng ý xử lý dữ liệu cá nhân; lưu thời điểm và phiên bản nội dung đồng ý. Mỗi số tối đa một đăng ký chờ; gửi lại cùng số với mật khẩu khác thì bỏ mật khẩu đã lưu; tối đa 10 lần gửi mỗi 15 phút trên một IP (không tính lần nhập sai); nhập sai nhiều chỗ thì báo đủ các lỗi cùng lúc. Khách nhận cùng một câu trả lời dù số mới, đang chờ hay đã là hội viên. Số đã có hồ sơ thì lễ tân thấy tên trong hồ sơ cạnh tên vừa gửi, gọi xác nhận rồi duyệt: các gói được thêm vào hồ sơ đó, không lập hồ sơ thứ hai; họ tên, ghi chú và mật khẩu cổng của hồ sơ giữ nguyên, mật khẩu gửi kèm bị bỏ (chưa có mật khẩu thì cấp mã kích hoạt, cổng đang khóa thì vẫn khóa); hồ sơ ngừng hoạt động được mở lại. Gói thời hạn còn hạn đã gồm hết quyền của gói mới thì gói mới bắt đầu ngay sau ngày hết hạn của gói cũ; các gói khác và gói PT bắt đầu từ ngày lễ tân chọn. Gói mà khách đang có sẵn quyền nhờ một gói khác loại thì màn hình duyệt tự bỏ tích và ghi lý do, lễ tân tích lại được; gia hạn cùng loại vẫn chọn sẵn. Không chọn cùng lúc hai gói PT, hoặc hai gói thời hạn mà gói này đã gồm hết quyền của gói kia. Lễ tân đổi được danh sách gói khi duyệt. Duyệt khách mới thì tạo hội viên, mỗi gói một đăng ký gói, lịch PT cố định (nếu có), phiếu thu theo BR-37 và tài khoản cổng trong một transaction; khách đăng nhập được ngay bằng mật khẩu đã đặt, đăng ký không có mật khẩu thì cấp mã kích hoạt (BR-28). Từ chối bắt buộc lý do và xóa họ tên, số điện thoại, ghi chú, mật khẩu. Chi tiết: ADR-016.
- **BR-37 Phiếu thu giả định.** Khi duyệt đăng ký trực tuyến, hệ thống giả định lễ tân đã thu đủ tiền: lập cho mỗi gói một phiếu thu `method = ASSUMED` đúng bằng thành tiền, nên gói hiệu lực và hết nợ. Phiếu này không tính vào doanh thu thực thu (BR-17) và doanh thu chưa thực hiện (BR-30), hiển thị riêng, in ra có dấu "GIẢ ĐỊNH", không sinh hoa hồng sale; không form thu tiền nào chọn được phương thức này. Khi nhận tiền thật: hủy phiếu giả định (BR-04a), lập phiếu thu thật.
- **BR-38 Quyền của gói.** Mỗi gói khai báo có tập tự do hay không, và học được lớp nhóm nào: mọi lớp, không lớp nào, hoặc một số loại lớp. Gói phải có ít nhất một quyền. Quyền được chép vào đăng ký lúc bán, sửa gói không đổi đăng ký đã bán. Đăng ký bán trước 29/12/2026 giữ quyền vào mọi lớp. Chi tiết: ADR-017.
- **BR-39 Liên hệ phòng gym.** Hội viên gửi tin theo loại việc trên cổng; Lễ tân hoặc Quản lý trả lời, hội viên chỉ thấy tên "Phòng gym". Thời gian chờ tính từ tin đầu tiên chưa được trả lời; nhắn thêm khi đang chờ không tính lại từ đầu. Trả lời thì tin rời danh sách chờ; hội viên nhắn thêm thì quay lại. Chỉ bỏ qua không trả lời được khi phòng gym đã trả lời ít nhất một lần. Người trả lời phải đang thấy tin mới nhất. Mỗi hội viên tối đa 5 tin chờ cùng lúc. Nội dung tin không chép sang nhật ký thao tác. Chi tiết: ADR-018.
- **BR-40 Đánh giá buổi tập.** Hội viên có mặt ở lớp (ATTENDED, lớp đã kết thúc) hoặc có buổi PT DONE được chấm 1 đến 5 sao cho buổi tập và cho người thực dạy, kèm nhận xét tối đa 500 ký tự. Mỗi buổi một phiếu, gửi và sửa trong `[FEEDBACK_WINDOW_DAYS]` ngày sau ngày tập. Quản lý xem đủ kèm tên hội viên, theo tháng của buổi tập. HLV chỉ xem điểm trung bình và nhận xét không ghi tên, ngày, khi có từ `[FEEDBACK_MIN_MEMBERS]` hội viên đã chấm mình. Điểm danh sửa lại thành Vắng thì phiếu không được tính. Điểm không ảnh hưởng hoa hồng và lương.
- **BR-41 Khách tiềm năng.** Người đã hỏi giá mà chưa mua, do một nhân viên phụ trách (Sale, Lễ tân hoặc Quản lý). Chỉ lưu khi khách đồng ý cho giữ số và gọi lại; lưu thời điểm đồng ý. Mỗi số điện thoại chỉ một người chăm; thêm trùng thì báo tên người đang phụ trách. Mỗi lần gọi ghi một kết quả: Hẹn gọi lại, Không nghe máy (cả hai bắt buộc ngày hẹn từ hôm nay trở đi), Đồng ý mua (chuyển lễ tân, vẫn đổi lại được), Không mua (bắt buộc lý do; đóng và xóa họ tên, số điện thoại, ghi chú, kể cả ghi chú các lần gọi trước). Sale chỉ thấy khách của mình (BR-25); Lễ tân và Quản lý thấy tất cả; chỉ Quản lý chuyển người phụ trách. Lễ tân lập gói từ khách tiềm năng: hồ sơ hội viên (hoặc hồ sơ trùng số), đăng ký gói và phiếu thu tạo trong một transaction, `saleEmployeeId` luôn là người phụ trách nên hoa hồng theo BR-12 về đúng người. Lễ tân bán thẳng cho hội viên cùng số và chọn đúng người phụ trách thì khách cũng tự đóng là Đã mua. Chi tiết: ADR-020.

## 9. Các câu hỏi thiết kế đã chốt

| # | Vấn đề | Cách xử lý trong GymApp |
|---|---|---|
| 1 | Hoa hồng sale tính trên thực thu hay giá trị hợp đồng | Thực thu, theo từng phiếu thu; lưu `rate` và `baseAmount` tại thời điểm phát sinh (BR-12) |
| 2 | Hủy phiếu thu | Chuyển trạng thái VOID, lưu lý do và thời điểm, không xóa (BR-04a) |
| 3 | Công nợ tính động hay lưu cột | Tính động từ `finalAmount − Σ phiếu thu VALID` (GYM-TK-03 mục 4) |
| 4 | Bảo lưu gói | Có, từ bản mở rộng ngày 20/12/2026: bảng SubscriptionFreeze, trạng thái FROZEN, giới hạn theo tham số (BR-18) |
| 5 | Doanh thu thực thu hay phân bổ theo thời gian dùng gói | Cả hai, ở hai báo cáo riêng: thực thu (BR-17) và phân bổ theo thời gian sử dụng (BR-30), có đối chiếu tự động |
| 6 | Làm thêm giờ | Không tính trong MVP (lương đơn giản hóa) |
| 7 | Kiểu dữ liệu tiền | Số nguyên `Int`, đơn vị đồng; VND không có phần lẻ nên không cần Decimal; tỷ lệ lưu `Float`, kết quả làm tròn `Math.round` |
| 8 | Reset dữ liệu demo | `npm run db:reset` xóa CSDL, chạy lại migration và seed |
