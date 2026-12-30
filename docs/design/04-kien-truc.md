---
ma_tai_lieu: GYM-TK-04
ten: Kiến trúc hệ thống, phân quyền và danh mục màn hình
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-04. Kiến trúc, phân quyền, màn hình

## 1. Công nghệ (phiên bản kiểm tra ngày 20/12/2026)

| Thành phần | Công nghệ | Phiên bản |
|---|---|---|
| Ngôn ngữ | TypeScript | 5.x |
| Framework full-stack | Next.js (App Router, React Server Components, Server Actions) | 16.5.3 |
| UI | React | 19.3 |
| CSS | Tailwind CSS (component giao diện tự viết, không dùng thư viện UI) | 4.3 |
| ORM | Prisma ORM (driver adapter better-sqlite3) | 7.10.1 |
| CSDL | SQLite (demo); PostgreSQL (triển khai thật) | |
| Xác thực | JWT (thư viện jose, HS256) trong cookie httpOnly; băm mật khẩu bcryptjs | jose 6.3, bcryptjs 3.0 |
| Kiểm tra dữ liệu | zod | 4.6 |
| Biểu đồ | recharts | 3.11 |
| Runtime | Node.js | ≥ 20 (demo trên 22) |

Lý do chọn: một codebase TypeScript duy nhất cho cả giao diện và xử lý phía server, không cần viết REST API riêng (dùng Server Actions), Prisma sinh kiểu dữ liệu tự động từ schema, SQLite không cần cài máy chủ CSDL nên chạy demo ngay.

## 2. Kiến trúc tổng thể

```mermaid
flowchart LR
  B[Trình duyệt<br/>React Client Components] -->|HTTP| P[proxy.ts<br/>kiểm tra JWT, điều hướng]
  P --> RSC[Server Components<br/>trang app/*]
  B -->|form submit| SA[Server Actions<br/>app/**/actions.ts]
  RSC --> SVC[Tầng nghiệp vụ<br/>src/lib/services/*]
  SA --> AUTH[requireRole]
  AUTH --> SVC
  SVC --> PRM[Prisma Client]
  PRM --> DB[(SQLite dev.db)]
  SVC --> SET[settings.ts<br/>tham số hiệu lực]
```

Phân lớp:
1. **Trình bày** (`src/app/**/page.tsx`, `src/components`): Server Components đọc dữ liệu và render; Client Components chỉ dùng cho tương tác (form, biểu đồ).
2. **Điều khiển** (`src/app/**/actions.ts`): Server Actions nhận form, kiểm tra quyền (`requireRole`), kiểm tra dữ liệu (zod), gọi tầng nghiệp vụ, `revalidatePath`, `redirect`.
3. **Nghiệp vụ** (`src/lib/services`): quy tắc tính toán (công nợ, check-in, hoa hồng, lương), transaction.
4. **Dữ liệu** (`src/lib/db.ts`, `prisma/`): Prisma Client, migration, seed.

## 3. Cấu trúc thư mục

```
gym-MQ/
├─ prisma/
│  ├─ schema.prisma        # mô hình dữ liệu
│  ├─ migrations/          # lịch sử migration
│  └─ seed.ts              # dữ liệu mẫu 3 tháng
├─ prisma.config.ts
├─ docs/design/            # bộ tài liệu thiết kế GYM-TK-01..06
├─ src/
│  ├─ proxy.ts             # chặn truy cập chưa đăng nhập / sai vai trò
│  ├─ app/
│  │  ├─ login/            # đăng nhập
│  │  └─ (app)/            # khu vực sau đăng nhập, dùng chung layout + menu
│  │     ├─ dashboard/  members/  packages/  subscriptions/
│  │     ├─ payments/   debts/    checkin/   classes/  pt/
│  │     ├─ employees/  attendance/ commissions/ payroll/
│  │     ├─ reports/    settings/
│  ├─ components/          # UI dùng chung (bảng, form, badge, chart)
│  ├─ lib/
│  │  ├─ db.ts             # Prisma Client singleton
│  │  ├─ auth.ts           # tạo/đọc JWT, requireRole
│  │  ├─ permissions.ts    # ma trận quyền
│  │  ├─ settings.ts       # đọc tham số theo ngày hiệu lực
│  │  ├─ format.ts         # định dạng tiền, ngày VN
│  │  ├─ constants.ts      # enum, nhãn tiếng Việt
│  │  └─ services/         # nghiệp vụ: subscription, payment, checkin, pt, payroll, report
│  └─ generated/prisma/    # Prisma Client sinh tự động (không commit)
└─ package.json
```

## 4. Ma trận phân quyền

Ký hiệu: **F** toàn quyền, **C** tạo + xem, **R** chỉ xem, **O** chỉ dữ liệu của mình, **–** không truy cập.

| Chức năng (route) | ADMIN | RECEPTIONIST | TRAINER | ACCOUNTANT | SALES |
|---|---|---|---|---|---|
| Việc hôm nay `/dashboard` | F | R | O | R | O |
| Hội viên `/members` | F | F | R | R | R |
| Gói tập `/packages` | F | R | R | R | R |
| Đăng ký gói `/subscriptions` | F | C | R | R | O (khách mình bán) |
| Bảo lưu gói (trong đăng ký) | F | C | – | – | – |
| Phiếu thu `/payments`, in phiếu | F | C | – | F | – |
| Công nợ `/debts` | F | R | – | F | – |
| Check-in `/checkin` | F | F | – | – | – |
| Lịch lớp `/classes` | F | C (đặt chỗ) | O (điểm danh) | – | – |
| Buổi PT `/pt` | F | C | O (xác nhận) | – | – |
| Yêu cầu lịch tập `/yeu-cau-lich`, lịch PT cố định | F | F | – | – | – |
| Đăng ký trực tuyến `/duyet-dang-ky` | F | F | – | – | – |
| Tin hội viên `/tin-hoi-vien` | F | F | – | – | – |
| Đánh giá `/danh-gia` | R | – | O (tổng hợp, ẩn tên) | – | – |
| Khách tiềm năng `/khach-tiem-nang` | F (chuyển người phụ trách) | F | – | – | O (khách mình phụ trách) |
| Nhân viên `/employees` | F | – | – | R | – |
| Chấm công `/attendance` | F | – | – | F | – |
| Hoa hồng `/commissions` | F | – | O | F | O |
| Bảng lương `/payroll` | F (duyệt) | – | O (phiếu lương) | C (lập, tính lại) | O (phiếu lương) |
| Báo cáo `/reports` | F | – | – | F | – |
| Tham số `/settings` | F | – | – | R | – |
| Nhật ký thao tác `/audit` | R | – | – | – | – |

Trang đăng ký hội viên `/dang-ky` là trang công khai (BR-36): chỉ ghi vào bảng chờ `OnlineRegistration`, không đọc hay trả lời gì về hội viên.

Chatbot tư vấn `/tu-van` là trang công khai dành cho khách hàng, nằm ngoài ma trận trên: `proxy.ts` cho qua không cần phiên đăng nhập; chỉ đọc dữ liệu công khai và gói của chính hội viên khi khớp mã + số điện thoại (BR-22).

Cơ chế: `proxy.ts` chặn route theo tiền tố; mỗi Server Action gọi `requireRole([...])` để chặn gọi trực tiếp; dữ liệu loại **O** lọc theo `session.employeeId` ở tầng truy vấn.

Cổng hội viên `/hoi-vien` cũng nằm ngoài ma trận (BR-28, ADR-011): tài khoản `MemberAccount`, cookie và JWT riêng, không dùng lẫn với phiên nhân viên; mỗi trang và action gọi `requireMember...` đối chiếu CSDL, dữ liệu lọc theo `memberId` của phiên. Cấp mã, khóa cổng: Quản lý, Lễ tân.

## 5. Danh mục màn hình

| Mã | Màn hình | Route | Thành phần chính |
|---|---|---|---|
| SC01 | Đăng nhập | `/login` | form username/password |
| SC02 | Việc hôm nay | `/dashboard` | việc đang chờ của từng vai, bấm vào là xử lý; Lễ tân có 4 nút tắt và lịch còn lại trong ngày, HLV có lịch dạy 7 ngày, Sale có hoa hồng, Quản lý và Kế toán có 4 thẻ KPI và biểu đồ doanh thu 6 tháng |
| SC03 | Danh sách hội viên | `/members` | tìm kiếm, lọc trạng thái, bảng phân trang |
| SC04 | Thêm/sửa hội viên | `/members/new`, `/members/[id]/edit` | form |
| SC05 | Chi tiết hội viên | `/members/[id]` | thông tin, tab đăng ký, phiếu thu, check-in, PT |
| SC06 | Gói tập | `/packages` | bảng + form thêm/sửa |
| SC07 | Đăng ký gói mới | `/subscriptions/new` | form chọn hội viên, gói, giảm giá, sale, PT, thu ngay |
| SC08 | Chi tiết đăng ký | `/subscriptions/[id]` | thông tin, phiếu thu, form thu thêm, buổi PT |
| SC09 | Phiếu thu | `/payments` | lọc theo ngày/phương thức, tổng tiền, nút Lập phiếu thu |
| SC10 | Công nợ | `/debts` | danh sách còn nợ, nút thu tiền |
| SC11 | Check-in | `/checkin` | ô nhập mã/SĐT/quét QR, camera quét QR, thẻ kết quả, danh sách đang có mặt |
| SC12 | Lịch lớp tuần | `/classes` | lưới tuần, tạo buổi, đặt chỗ, điểm danh |
| SC13 | Lịch PT | `/pt` | danh sách buổi theo ngày, đặt lịch, xác nhận |
| SC14 | Nhân viên | `/employees` | bảng, form, tạo tài khoản |
| SC15 | Chấm công | `/attendance` | lưới tháng, form chấm công ngày |
| SC16 | Hoa hồng | `/commissions` | lọc kỳ, tổng theo nhân viên, chi tiết |
| SC17 | Bảng lương | `/payroll`, `/payroll/[period]` | lập kỳ, bảng lương, tính lại, duyệt, phiếu lương |
| SC18 | Báo cáo | `/reports` | doanh thu theo tháng/gói/phương thức, hội viên mới, check-in theo khung giờ |
| SC18b | Báo cáo giữ chân hội viên | `/reports/giu-chan` | tỷ lệ gia hạn theo tháng/gói, danh sách nguy cơ nghỉ tập theo mức (BR-29) |
| SC18c | Doanh thu chưa thực hiện | `/reports/doanh-thu-chua-thuc-hien` | 4 thẻ số liệu, bảng đối chiếu đầu kỳ - cuối kỳ, số dư theo gói, biểu đồ thực thu và thực hiện theo tháng, chi tiết theo đăng ký (BR-30) |
| SC19 | Tham số | `/settings` | bảng tham số chia nhóm, nút "Đổi" ở từng dòng thêm giá trị mới có ngày hiệu lực |
| SC20 | Phiếu thu in | `/payments/[id]/print` | phiếu thu nội bộ khổ A5: số phiếu, người nộp, lý do, số tiền bằng số và bằng chữ, chỗ ký; dấu ĐÃ HỦY nếu phiếu bị hủy; nút In / Lưu PDF |
| SC21 | Nhật ký thao tác | `/audit` | lọc theo ngày, người, hành động, đối tượng; IP máy thực hiện |
| SC22 | Chatbot tư vấn khách hàng | `/tu-van` (công khai) | hỏi đáp gói tập, giá, lịch lớp, giờ mở cửa, cách đăng ký; hội viên tra cứu gói bằng mã + SĐT; nhãn chế độ AI / Offline / Tra cứu nội bộ |
| SC24 | Cổng hội viên: đăng nhập | `/hoi-vien/dang-nhap` | mã hội viên hoặc SĐT, mật khẩu |
| SC25 | Cổng hội viên: kích hoạt | `/hoi-vien/kich-hoat` | mã kích hoạt lễ tân cấp, đặt mật khẩu |
| SC26 | Cổng hội viên: trang chính | `/hoi-vien` | lời chào, các gói đang dùng và ngày hết hạn; nút Đặt lớp, Lịch PT, Gói của tôi, Liên hệ phòng gym; báo khi phòng gym đã trả lời tin; "Thẻ vào phòng tập" (mã QR tự đổi, chỉ dùng tại quầy); lịch sắp tới |
| SC27 | Cổng hội viên: đặt lớp | `/hoi-vien/lop-nhom` | lớp theo ngày, số chỗ còn, đặt và hủy chỗ |
| SC28 | Cổng hội viên: gói của tôi | `/hoi-vien/goi-tap` | gói, công nợ, phiếu thu, lượt vào |
| SC29 | Yêu cầu lịch tập | `/yeu-cau-lich` | phương án đang chờ, HLV rảnh hay vướng, đồng ý / đề nghị giờ khác / ghi chú / từ chối (BR-34) |
| SC30 | Cổng hội viên: lịch PT | `/hoi-vien/lich-pt` | buổi sắp tới, báo nghỉ, gửi và trả lời yêu cầu lịch tập (BR-34, BR-35) |
| SC31 | Đăng ký hội viên trực tuyến | `/dang-ky` (công khai) | họ tên, số điện thoại, mật khẩu, một hoặc nhiều gói, giờ muốn tập, ô đồng ý xử lý dữ liệu cá nhân (BR-36) |
| SC32 | Duyệt đăng ký trực tuyến | `/duyet-dang-ky` | đăng ký chờ, hồ sơ trùng số và ngày nối tiếp từng gói, chọn gói, HLV, khung giờ, duyệt / từ chối; khách chưa có mật khẩu thì mã kích hoạt hiện một lần (BR-36, BR-37) |
| SC33 | Lập phiếu thu | `/payments/new` | tìm khách, chọn gói còn nợ, số tiền, phương thức; lưu xong mở phiếu in |
| SC34 | Cổng hội viên: liên hệ phòng gym | `/hoi-vien/lien-he` | chọn loại việc, viết nội dung; các tin đã gửi, trả lời của phòng gym, nhắn thêm (BR-39) |
| SC35 | Tin hội viên | `/tin-hoi-vien` | tin chờ lâu nhất trước, thời gian đã chờ, gói khách đang dùng, ô trả lời; các tin đã trả lời gần đây (BR-39) |
| SC36 | Cổng hội viên: đánh giá buổi tập | `/hoi-vien/danh-gia` | buổi vừa tập chờ chấm, sao cho buổi tập và người dạy, nhận xét, sửa phiếu đã gửi (BR-40) |
| SC37 | Đánh giá của hội viên | `/danh-gia` | Quản lý: điểm theo người dạy, theo lớp, từng phiếu, lọc điểm thấp; HLV: điểm trung bình và nhận xét ẩn tên (BR-40) |
| SC38 | Khách tiềm năng | `/khach-tiem-nang`, `/khach-tiem-nang/new` | tìm, lọc theo tình trạng, ngày hẹn, trễ hẹn; thêm khách kèm ô đồng ý (BR-41) |
| SC39 | Chi tiết khách tiềm năng | `/khach-tiem-nang/[id]` | ghi kết quả gọi, lịch sử liên hệ, sửa thông tin, chuyển người phụ trách; nút lập gói cho Lễ tân (form SC07 điền sẵn, ảnh SC07c) |

## 6. Định hướng trên giao diện

Ở mọi trang và mọi cỡ màn hình, người dùng biết mình đang dùng tài khoản nào, ở mục nào, quay lại bằng cách nào và đang ở khu nào.

| Câu hỏi của người dùng | Màn hình hẹp (dưới 1024 px) | Màn hình rộng |
|---|---|---|
| Tài khoản, vai trò nào? | Góc phải thanh trên cùng, bấm vào mở menu có nút đăng xuất | Cuối sidebar |
| Đang ở mục nào? | Thanh vị trí dưới thanh trên cùng, dính khi cuộn | Mục tô sáng trên sidebar; trang con có thêm thanh vị trí |
| Quay lại đâu? | Nút "‹ tên mục cha" trên thanh vị trí | Như màn hình hẹp |
| Khu nào? | "Khu nhân viên", biểu tượng tab xanh dương; cổng hội viên: đầu trang và biểu tượng tab xanh lá | Như màn hình hẹp |

- Tên mục, trang con và nơi quay lại khai báo một chỗ: `src/lib/menu.ts`. `tests/unit/dinh-huong.test.mts` báo lỗi khi thêm trang mà quên khai tên hoặc quên đặt tên tab trình duyệt.
- Các tab của một trình duyệt dùng chung phiên đăng nhập. Khi một tab đăng nhập tài khoản khác, tab còn lại tự tải lại tên và vai trò (`src/components/account-sync.tsx`).

### 6.1. Việc hôm nay theo vai

| Vai | Việc hiện trên màn hình, theo thứ tự |
|---|---|
| Lễ tân | Đăng ký trực tuyến chờ duyệt; yêu cầu lịch tập chờ trả lời; tin hội viên chưa trả lời (BR-39); khách đồng ý mua chờ lập gói và khách tiềm năng mình phụ trách tới hẹn gọi (BR-41); gói sắp hết hạn cần gọi (BR-06); buổi PT đã qua chưa xác nhận; công nợ |
| HLV | Buổi PT của mình chưa xác nhận; lớp đã dạy chưa điểm danh xong |
| Nhân viên kinh doanh | Khách tiềm năng tới hẹn gọi (BR-41); khách mình bán sắp hết hạn; khách mình bán còn nợ (BR-21) |
| Kế toán | Nhân viên chưa chấm công hôm nay; bảng lương tháng trước chưa lập; công nợ |
| Quản lý | Bảng lương chờ duyệt (BR-16); các việc của Lễ tân; lớp chưa điểm danh xong |

- Việc suy ra từ dữ liệu lúc mở trang (`src/lib/services/today.ts`), không lưu danh sách việc riêng. Xử lý xong ở trang nghiệp vụ thì việc tự biến mất.
- Khách đã có gói cùng loại nối tiếp thì không nằm trong danh sách cần gọi gia hạn.
- Menu xếp theo vai trong `src/lib/menu.ts`: việc chính ở trên, việc ít dùng ở dưới, nhóm "Thiết lập" của Quản lý ở cuối. Test bắt menu phải khớp ma trận quyền ở mục 4.

### 6.2. Chỉ bước tiếp theo

| Vừa xong | App chỉ tiếp |
|---|---|
| Thêm hội viên, hoặc hội viên hết gói | Đăng ký gói |
| Đăng ký gói còn nợ | Thu nốt tiền |
| Đăng ký gói PT chưa xếp đủ buổi | Xếp lịch PT |
| Thu đủ tiền, khách chưa có tài khoản cổng | Cấp mã cổng hội viên |
| Lập phiếu thu | In phiếu cho khách |
| Cấp mã kích hoạt | Tin nhắn soạn sẵn có đường dẫn và mã, bấm để sao chép |
| Duyệt đăng ký trực tuyến | Tin nhắn soạn sẵn có đường dẫn đăng nhập (hoặc kích hoạt, khi khách chưa có mật khẩu), bấm để sao chép; tin không chứa mật khẩu |
| Check-in khách còn nợ hoặc sắp hết hạn | Thu tiền, gia hạn |
| Ghi khách tiềm năng Đồng ý mua | Lễ tân lập gói, form điền sẵn |
| Tính lương | Xem lại, duyệt |

### 6.3. Thông báo lỗi và trang bản cũ

- Mọi câu báo lỗi là tiếng Việt. Schema nào quên ghi câu báo lỗi thì dùng câu chung ở `src/lib/form-errors.ts`, không lộ câu tiếng Anh của zod.
- Mỗi lần build có một mã (`APP_BUILD` trong `next.config.ts`), ghi vào cả trang lẫn máy chủ. Khi thao tác báo lỗi mà hai mã khác nhau, hoặc form gửi lên thiếu hẳn một ô, hoặc máy chủ không còn thao tác đó, thì trang đang mở là bản cũ: form báo rõ và có nút "Tải lại trang".
- Form có `draftKey` (đăng ký hội viên `/dang-ky`, thêm hội viên) giữ nội dung đã điền qua lần tải lại, trong `sessionStorage` của tab đó, điền lại xong xóa ngay. Không giữ mật khẩu và ô đồng ý, vì khách phải đọc lại nội dung đồng ý của bản mới.

### 6.4. Sửa sau lần dùng thử như người mới

| Chỗ người mới vấp | Cách xử lý |
|---|---|
| Bấm xong dòng biến mất, không biết đã làm được chưa | Báo kết quả ở cuối màn hình trong 10 giây (`toast` của `ActionForm`, `src/components/toast.tsx`) |
| Check-in bị từ chối, không biết làm gì tiếp | Có nút mở hồ sơ hội viên; gõ tên thay vì mã thì có nút tìm theo tên |
| Danh sách chọn hội viên dài, không gõ tìm được trên máy tính bảng | Ô tìm theo tên không dấu, số điện thoại, mã (`src/components/member-select.tsx`) |
| Nút "Hoàn thành", "Kết thúc lớp" hiện cả khi chưa tới giờ | Chỉ hiện từ giờ bắt đầu; máy chủ cũng từ chối |
| "Hủy lớp", "Hủy chỗ", "HV báo nghỉ" chạy ngay khi chạm nhầm | Hỏi lại trước khi làm |
| Chấm công xong phải tự tìm người kế tiếp | Chọn sẵn người chưa chấm hôm nay |
| Số điện thoại gõ có dấu cách bị từ chối | Tự bỏ dấu cách, dấu chấm, đổi +84 thành 0 (`src/lib/phone.ts`) |

## 7. Chatbot tư vấn khách hàng

- **Hai chế độ.** Mặc định chạy **offline**: nhận diện ý định bằng từ khóa tiếng Việt (bỏ dấu), không cần Internet, chắc chắn chạy khi bảo vệ. Khi đặt `GEMINI_API_KEY`, câu hỏi chung dùng **Google Gemini** qua REST API với cơ chế gọi hàm (function calling); lỗi mạng hoặc hết hạn mức thì tự quay về offline. `ASSISTANT_MODE=offline` ép chạy offline.
- **Không để AI tự truy cập CSDL.** Gemini chỉ được gọi 4 hàm chỉ đọc trả thông tin công khai: danh sách gói tập, lịch lớp, thông tin phòng tập (tên, địa chỉ, giờ mở cửa, hotline), cách đăng ký.
- **Dữ liệu cá nhân không ra khỏi máy chủ (BR-22).** Câu hỏi có mã hội viên hoặc số điện thoại, hoặc hỏi về gói của chính mình, được `src/lib/assistant/index.ts` chặn trước khi tới Gemini và xử lý cục bộ (nhãn "Tra cứu nội bộ, không gửi AI"). Lịch sử hội thoại gửi Gemini được lọc bỏ các lượt đó. Tra cứu cần khớp cả mã lẫn số điện thoại; giới hạn tần suất theo IP (`src/lib/rate-limit.ts`): 20 câu/phút, 5 lần tra cứu/15 phút.
- **Nhà cung cấp thay được.** Lớp gọi AI nằm riêng ở `src/lib/assistant/gemini.ts`; đổi model bằng `GEMINI_MODEL`. Gói miễn phí và tên model của Google có thể thay đổi, cần kiểm tra lại trên Google AI Studio trước khi dùng.
