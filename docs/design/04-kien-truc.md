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
| Dashboard `/dashboard` | F | R | O | R | O |
| Hội viên `/members` | F | F | R | R | R |
| Gói tập `/packages` | F | R | R | R | R |
| Đăng ký gói `/subscriptions` | F | C | R | R | O (khách mình bán) |
| Bảo lưu gói (trong đăng ký) | F | C | – | – | – |
| Phiếu thu `/payments`, in phiếu | F | C | – | F | – |
| Công nợ `/debts` | F | R | – | F | – |
| Check-in `/checkin` | F | F | – | – | – |
| Lịch lớp `/classes` | F | C (đặt chỗ) | O (điểm danh) | – | – |
| Buổi PT `/pt` | F | C | O (xác nhận) | – | – |
| Nhân viên `/employees` | F | – | – | R | – |
| Chấm công `/attendance` | F | – | – | F | – |
| Hoa hồng `/commissions` | F | – | O | F | O |
| Bảng lương `/payroll` | F (duyệt) | – | O (phiếu lương) | C (lập, tính lại) | O (phiếu lương) |
| Báo cáo `/reports` | F | – | – | F | – |
| Tham số `/settings` | F | – | – | R | – |
| Nhật ký thao tác `/audit` | R | – | – | – | – |
| Trợ lý ảo `/assistant` | O | O | O | O | O |

Trợ lý ảo (O): chỉ trả lời trong phạm vi dữ liệu vai trò đó được xem, vì mọi câu trả lời đi qua cùng bộ hàm tra cứu có kiểm tra quyền (`src/lib/assistant/tools.ts`).

Cơ chế: `proxy.ts` chặn route theo tiền tố; mỗi Server Action gọi `requireRole([...])` để chặn gọi trực tiếp; dữ liệu loại **O** lọc theo `session.employeeId` ở tầng truy vấn.

## 5. Danh mục màn hình

| Mã | Màn hình | Route | Thành phần chính |
|---|---|---|---|
| SC01 | Đăng nhập | `/login` | form username/password |
| SC02 | Dashboard | `/dashboard` | 4 thẻ KPI, biểu đồ doanh thu 6 tháng, danh sách sắp hết hạn, check-in gần nhất |
| SC03 | Danh sách hội viên | `/members` | tìm kiếm, lọc trạng thái, bảng phân trang |
| SC04 | Thêm/sửa hội viên | `/members/new`, `/members/[id]/edit` | form |
| SC05 | Chi tiết hội viên | `/members/[id]` | thông tin, tab đăng ký, phiếu thu, check-in, PT |
| SC06 | Gói tập | `/packages` | bảng + form thêm/sửa |
| SC07 | Đăng ký gói mới | `/subscriptions/new` | form chọn hội viên, gói, giảm giá, sale, PT, thu ngay |
| SC08 | Chi tiết đăng ký | `/subscriptions/[id]` | thông tin, phiếu thu, form thu thêm, buổi PT |
| SC09 | Phiếu thu | `/payments` | lọc theo ngày/phương thức, tổng tiền |
| SC10 | Công nợ | `/debts` | danh sách còn nợ, nút thu tiền |
| SC11 | Check-in | `/checkin` | ô nhập mã/SĐT, thẻ kết quả, danh sách đang có mặt |
| SC12 | Lịch lớp tuần | `/classes` | lưới tuần, tạo buổi, đặt chỗ, điểm danh |
| SC13 | Lịch PT | `/pt` | danh sách buổi theo ngày, đặt lịch, xác nhận |
| SC14 | Nhân viên | `/employees` | bảng, form, tạo tài khoản |
| SC15 | Chấm công | `/attendance` | lưới tháng, form chấm công ngày |
| SC16 | Hoa hồng | `/commissions` | lọc kỳ, tổng theo nhân viên, chi tiết |
| SC17 | Bảng lương | `/payroll`, `/payroll/[period]` | lập kỳ, bảng lương, tính lại, duyệt, phiếu lương |
| SC18 | Báo cáo | `/reports` | doanh thu theo tháng/gói/phương thức, hội viên mới, check-in theo khung giờ |
| SC19 | Tham số | `/settings` | bảng tham số, thêm giá trị mới có ngày hiệu lực |
| SC20 | Phiếu thu in | `/payments/[id]/print` | phiếu thu nội bộ khổ A5: số phiếu, người nộp, lý do, số tiền bằng số và bằng chữ, chỗ ký; dấu ĐÃ HỦY nếu phiếu bị hủy; nút In / Lưu PDF |
| SC21 | Nhật ký thao tác | `/audit` | lọc theo ngày, người, hành động, đối tượng; IP máy thực hiện |
| SC22 | Trợ lý ảo | `/assistant` + nút chat nổi | hỏi đáp tiếng Việt; chế độ offline theo mẫu câu, chế độ AI (Gemini) khi có khóa API |

## 7. Trợ lý ảo (chatbot)

- **Hai chế độ.** Mặc định chạy **offline**: nhận diện ý định bằng từ khóa tiếng Việt (bỏ dấu), không cần Internet, chắc chắn chạy khi bảo vệ. Khi đặt `GEMINI_API_KEY`, trợ lý dùng **Google Gemini** qua REST API với cơ chế gọi hàm (function calling); lỗi mạng hoặc hết hạn mức thì tự quay về offline. `ASSISTANT_MODE=offline` ép chạy offline.
- **Không để AI tự truy cập CSDL.** Gemini chỉ được gọi 10 hàm tra cứu chỉ đọc (hội viên, gói tập, lịch lớp, lịch PT, doanh thu, công nợ, gói sắp hết hạn, hoa hồng của tôi, tình hình hôm nay, hướng dẫn thao tác). Mỗi hàm tự kiểm tra vai trò người hỏi, nên AI không thể trả lời vượt quyền.
- **Nhà cung cấp thay được.** Lớp gọi AI nằm riêng ở `src/lib/assistant/gemini.ts`; đổi model bằng `GEMINI_MODEL`. Gói miễn phí và tên model của Google có thể thay đổi, cần kiểm tra lại trên Google AI Studio trước khi dùng.
