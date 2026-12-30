# GymApp – Quản lý phòng Gym bằng webapp

Đồ án tốt nghiệp kỹ sư Công nghệ thông tin. Ứng dụng web quản lý vận hành một phòng gym: hội viên, gói tập, đăng ký và thu tiền, công nợ, check-in, lịch lớp nhóm và PT, nhân sự, chấm công, hoa hồng, bảng lương đơn giản hóa, báo cáo; bảo lưu gói, in phiếu thu A5, nhật ký thao tác, vai trò nhân viên kinh doanh và chatbot tư vấn khách hàng (trang công khai `/tu-van`); cổng hội viên trên điện thoại (`/hoi-vien`): xem gói, tự đặt lớp, xin lịch tập PT, nhắn phòng gym, đánh giá buổi tập, check-in bằng mã QR; khách mới tự đăng ký tại `/dang-ky`, lễ tân duyệt.

## Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Framework | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript |
| CSDL | SQLite qua Prisma ORM 7 (driver adapter better-sqlite3) cho bản demo; PostgreSQL (adapter pg) trên máy chủ, chọn theo `DATABASE_URL` |
| Giao diện | Tailwind CSS 4, component tự viết; biểu đồ recharts |
| Xác thực | JWT (jose, HS256) trong cookie httpOnly; mật khẩu băm bcrypt |
| Kiểm tra dữ liệu | zod |
| Kiểm thử | Kịch bản end-to-end bằng playwright-core |

## Cài đặt và chạy demo

Yêu cầu: Node.js 20 trở lên (khuyến nghị 22), npm.

```bash
git clone https://github.com/vivalsystems/gym-MQ.git
cd gym-MQ
npm install                # tự chạy prisma generate
cp .env.example .env       # Windows: copy .env.example .env
npm run setup              # tạo CSDL dev.db và nạp dữ liệu mẫu ~4 tháng
npm run dev                # mở http://localhost:3000
```

Bản build chạy nhanh hơn khi demo trước hội đồng:

```bash
npm run build
npm start
```

### Triển khai lên máy chủ (DEV, TEST, DEMO)

Máy chủ Windows 10 dùng PostgreSQL, ba bản tách biệt, reverse proxy trên NAS: xem
[GYM-TK-08](docs/trien-khai/may-chu-win10.md) và script `scripts/may-chu/`. Chạy bản production sau proxy bằng
`npm run start:server` (`server.mjs`: chỉ tin X-Forwarded-For từ IP trong `TRUSTED_PROXY_IPS`).

### Tài khoản demo (mật khẩu `123456`)

| Tài khoản | Vai trò | Thử gì |
|---|---|---|
| `admin` | Quản lý | Toàn bộ chức năng, duyệt bảng lương, sửa tham số |
| `letan` | Lễ tân | Check-in, thêm hội viên, đăng ký gói, thu tiền, đặt lịch |
| `ketoan` | Kế toán | Phiếu thu, hủy phiếu, công nợ, chấm công, tính lương, báo cáo |
| `pt1` | Huấn luyện viên | Lịch dạy của mình, xác nhận buổi PT, hoa hồng và phiếu lương của mình |
| `sale1` | Nhân viên kinh doanh | Khách tiềm năng cần gọi, khách do mình bán, khách sắp hết hạn, hoa hồng và phiếu lương của mình |

Cổng hội viên `/hoi-vien`: `HV0001`, mật khẩu `123456` (seed tạo sẵn tài khoản cho 3 hội viên, in mã ở cuối lệnh). Tại quầy, máy quét USB quét thẳng vào ô nhập của trang Check-in; nút "Quét QR bằng camera" cần HTTPS hoặc localhost. Hai đăng ký trực tuyến mẫu đang chờ duyệt đã đặt sẵn mật khẩu `matkhau123`, duyệt xong đăng nhập được ngay.

### Lệnh dữ liệu

| Lệnh | Tác dụng |
|---|---|
| `npm run db:seed` | Xóa dữ liệu và nạp lại bộ dữ liệu mẫu (tính lùi từ ngày chạy) |
| `npm run db:reset` | Xóa CSDL, chạy lại toàn bộ migration và seed |
| `npm run db:migrate` | Tạo migration mới sau khi sửa `prisma/schema.prisma` |
| `npx prisma studio` | Xem/sửa dữ liệu trực tiếp trên trình duyệt |

Nên chạy `npm run db:seed` ngay trước buổi bảo vệ để dữ liệu "hôm nay", "sắp hết hạn", "check-in hôm nay" khớp với ngày demo.

## Kiểm thử

[![CI](https://github.com/vivalsystems/gym-MQ/actions/workflows/ci.yml/badge.svg)](https://github.com/vivalsystems/gym-MQ/actions/workflows/ci.yml)

Kiểm thử tầng nghiệp vụ (179 ca, gồm test đếm câu truy vấn chống N+1 và test với 1.200 hội viên, mỗi ca ứng với quy tắc BR-xx của GYM-TK-05, dùng CSDL SQLite tạm riêng, không đụng dữ liệu demo):

```bash
npm run test:logic
```

Kiểm thử end-to-end trên giao diện:

```bash
npm run build && npm start          # cửa sổ 1
npm run db:seed && npm run test:e2e # cửa sổ 2, cần Google Chrome
```

46 kịch bản TC01–TC47 (không có TC40) trong `tests/e2e.mjs`: đăng nhập, trùng dữ liệu, giảm giá vượt mức, thu vượt công nợ, check-in (không có gói, cảnh báo nợ, check-in lặp), hủy phiếu thu có lưu vết, phân quyền theo vai trò, xác nhận buổi PT, tính và duyệt lương, khóa bảng lương đã duyệt, bảo lưu gói, in phiếu thu, nhật ký thao tác, phạm vi dữ liệu của Sale và HLV (đổi id trên URL bị chặn), ma trận quyền đầy đủ mọi trang × mọi vai trò (tự sinh từ `permissions.ts`), tạm khóa khi dò mật khẩu, chatbot tư vấn khách hàng công khai, đổi HLV dạy thay, cổng hội viên và check-in QR, báo cáo giữ chân hội viên, báo cáo doanh thu chưa thực hiện, lịch PT cố định và yêu cầu lịch tập, đăng ký hội viên trực tuyến và phiếu thu giả định, định hướng trên màn hình hẹp, việc hôm nay theo vai và chỉ bước tiếp theo, trang mở từ trước lần nâng cấp, các chỗ người mới dễ vấp, lập phiếu thu từ trang Phiếu thu, hội viên nhắn phòng gym và lễ tân trả lời, hội viên đánh giá buổi tập và người dạy, khách tiềm năng từ lúc hỏi giá tới lúc lập gói.

Kiểm thử tranh chấp đồng thời trên PostgreSQL (BR-23, BR-24; xem [ADR-005](docs/adr/ADR-005-kiem-thu-tranh-chap-postgresql.md)): mỗi kịch bản bắn 8 yêu cầu cùng lúc (8 lễ tân check-in một hội viên, 8 lần thu cho cùng công nợ, 8 hội viên tranh 3 chỗ lớp...) và kiểm tra kết quả cuối vẫn đúng quy tắc.

```bash
# DATABASE_URL trỏ PostgreSQL để Prisma Client sinh cho PostgreSQL; TEST_PG_URL là CSDL trống dành cho test (bị xóa sạch)
DATABASE_URL=postgresql://... npx prisma generate
TEST_PG_URL=postgresql://.../gym_test npm run test:pg
```

Ma trận truy vết quy tắc nghiệp vụ (BR-xx trong GYM-TK-05/ADR → mã nguồn → kiểm thử): `npm run br:trace`. CI chạy với `--check` để chặn mã nhắc tới quy tắc chưa có trong tài liệu.

`npm run test:unit` chỉ kiểm thử tiện ích máy chủ (đọc IP qua reverse proxy tin cậy); kiểm thử quy tắc nghiệp vụ là `npm run test:logic`.

Chụp lại ảnh màn hình SC01–SC39 cho quyển đồ án (app đang chạy, dữ liệu vừa seed): `npm run screenshots`, ảnh ghi vào `screenshots-output/`.

Trên Linux không có Chrome cài theo kênh chuẩn: `CHROME_PATH=/duong/dan/chrome npm run test:e2e`.

GitHub Actions (`.github/workflows/ci.yml`) mỗi lần đẩy code lên `main` hoặc mở pull request chạy hai job song song: (1) SQLite: lint, kiểm tra kiểu, `test:logic`, `test:unit`, `db:pg-check`, build, `test:e2e`; (2) PostgreSQL 16: `test:pg`, build, migration + seed, `test:e2e`.

### Trước buổi bảo vệ

```bash
npm run demo   # nạp lại dữ liệu mẫu theo ngày hôm nay, build, chạy bản production tại http://localhost:3000
```

## Mô phỏng một ngày làm việc theo vai trò

`scripts/mo-phong/mot-ngay.mjs` (GYM-MP-02) đóng vai 5 người dùng của tài liệu persona GYM-MP-01 (`docs/mo-phong/`): lễ tân ca sáng, HLV, kế toán, lễ tân ca chiều, quản lý. Mỗi người một phiên đăng nhập riêng, thao tác trên giao diện thật theo dòng thời gian 05:45–21:30: check-in giờ cao điểm, gia hạn khách hết hạn, đăng ký khách mới trả trước một phần, đặt lớp, xếp lịch PT (tự đổi giờ khi HLV kín lịch), chấm công, thu nợ, thử vào trang ngoài quyền, cuối ngày đối chiếu doanh thu trên Tổng quan với số tiền đã thu.

```bash
npm run build && npm start          # cửa sổ 1
npm run db:seed && npm run sim:day  # cửa sổ 2, cần Google Chrome
SIM_HEADED=1 SIM_CHAM_MS=400 npm run sim:day   # mở cửa sổ trình duyệt, chạy chậm để trình diễn
```

Kết quả ghi vào `mo-phong-output/<ngày-giờ>/`: `nhat-ky.md` (GYM-MP-03, dòng thời gian và tổng hợp) và ảnh chụp từng bước. Script ghi dữ liệu thật vào CSDL; chạy lại `npm run db:seed` để về dữ liệu mẫu. Các biến tùy chỉnh (số lượt check-in, hạt giống ngẫu nhiên...) ghi ở đầu file script.

## Đo tải

`npm run load:test` dựng CSDL riêng (90, 1.090 và 5.090 hội viên), chạy bản production, đo thời gian phản hồi từng màn hình và ép tải tới 50 luồng, rồi đối chiếu CSDL. Kết quả và cách chạy với PostgreSQL: [GYM-DT-01](docs/do-tai/GYM-DT-01-do-tai.md).

## Cấu trúc thư mục

```
prisma/schema.prisma      Mô hình dữ liệu (nguồn chuẩn cho ERD)
prisma/seed.ts            Dữ liệu mẫu, gọi chính các hàm nghiệp vụ
docs/design/              Tài liệu thiết kế GYM-TK-01..07
src/proxy.ts              Chặn truy cập chưa đăng nhập / sai vai trò
src/app/login/            Đăng nhập
src/app/dang-ky/          Khách đăng ký hội viên trực tuyến (công khai)
src/app/hoi-vien/         Cổng hội viên: kích hoạt, thẻ QR, đặt lớp, gói của tôi (phiên riêng)
src/app/(app)/<module>/   Trang (page.tsx) và Server Action (actions.ts) của từng phân hệ
src/components/           Component giao diện dùng chung
src/lib/services/         Quy tắc nghiệp vụ: đăng ký, bảo lưu, thu tiền, check-in, lịch, chấm công, lương, báo cáo, nhật ký
src/lib/assistant/        Chatbot tư vấn khách: thông tin công khai, tra cứu gói bằng mã + SĐT (cục bộ), offline/Gemini
src/lib/settings.ts       Đọc tham số nghiệp vụ theo ngày hiệu lực
src/lib/permissions.ts    Ma trận phân quyền
tests/unit/               Kiểm thử tầng nghiệp vụ (npm run test:logic)
tests/e2e.mjs             Kịch bản kiểm thử tự động
docs/mo-phong/            Persona người dùng, kịch bản một ngày (GYM-MP-01)
scripts/do-tai/           Đo tải và thời gian phản hồi (GYM-DT-01)
scripts/mo-phong/         Script mô phỏng một ngày làm việc theo vai trò (GYM-MP-02)
```

## Tài liệu thiết kế

| Mã | Tài liệu |
|---|---|
| [GYM-TK-01](docs/design/01-dac-ta-yeu-cau.md) | Đặc tả yêu cầu |
| [GYM-TK-02](docs/design/02-use-case.md) | Use case |
| [GYM-TK-03](docs/design/03-erd.md) | ERD và từ điển dữ liệu |
| [GYM-TK-04](docs/design/04-kien-truc.md) | Kiến trúc, phân quyền, danh mục màn hình |
| [GYM-TK-05](docs/design/05-quy-tac-nghiep-vu.md) | Quy tắc nghiệp vụ và công thức |
| [GYM-TK-06](docs/design/06-bang-tham-so.md) | Bảng tham số |
| [GYM-TK-07](docs/design/07-kiem-thu.md) | Kiểm thử |
| [GYM-DT-01](docs/do-tai/GYM-DT-01-do-tai.md) | Đo tải và thời gian phản hồi |

Lý do của các quyết định thiết kế (khóa dòng, ràng buộc CSDL, chống gửi lặp, phạm vi dữ liệu, kiểm thử tranh chấp) ghi trong [docs/adr](docs/adr/README.md) (ADR-001..014).

## Giới hạn của MVP

Một chi nhánh; cổng hội viên chưa có thanh toán online, tự đăng ký gói; phiếu thu in là chứng từ nội bộ, chưa xuất hóa đơn điện tử; bảng lương đơn giản hóa (chưa tính BHXH, BHYT, BHTN, thuế TNCN, làm thêm giờ); doanh thu báo cáo theo tiền thực thu, chưa phân bổ theo thời gian sử dụng gói.
