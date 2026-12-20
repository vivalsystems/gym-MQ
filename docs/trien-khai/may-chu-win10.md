---
ma_tai_lieu: GYM-TK-08
ten: Triển khai GymApp lên máy chủ Windows 10 (DEV, TEST, DEMO)
phien_ban: 0.1
ngay: 20/12/2026
---

# GYM-TK-08. Triển khai GymApp lên máy chủ Windows 10

Căn cứ: phương án máy chủ Windows 10 do dự án Vival Suite chốt ngày 20/12/2026 (VS-SUITE-TH-007 v0.2 mục 8). GymApp là
app kiểm nghiệm đầu tiên; script chuyển từ `vivalsystems/vival-suite` `scripts/may-chu/` (PR #100) và đã sửa các lỗi
ghi ở [GYM-TK-08a](loi-script-suite.md). Chỉ dữ liệu mẫu tổng hợp, không dữ liệu cá nhân thật.

> Script đã kiểm cú pháp PowerShell và chạy thử phần PostgreSQL (tạo role, sao lưu, khôi phục mốc) trên Linux, nhưng
> **chưa chạy trên Windows**. Chạy lần lượt từng dòng; dòng nào báo lỗi thì dừng, chụp màn hình thông báo (không chụp mật
> khẩu) gửi vào luồng. Mỗi lỗi mới ghi thêm vào GYM-TK-08a để dự án Suite sửa theo.

## Tổng quan

| | DEV | TEST | DEMO |
| --- | --- | --- | --- |
| Thư mục | `F:\Projects\GymApp` (chỉ B) | `C:\GymApp\test` | `C:\GymApp\demo` |
| Chạy | `npx next dev -p 3400` ở phiên B | Tác vụ "GymApp - Ban TEST", tài khoản `svcvival` | Tác vụ "GymApp - Ban DEMO", tài khoản `svcvival` |
| Cổng app | 3400, trên máy (hoặc dải VPN nếu bật) | 3410, chỉ NAS | 3420, chỉ NAS |
| PostgreSQL | Cụm mặc định 5432 (chung với Suite DEV), DB và role `gymapp_dev` | Cụm riêng 5443, dịch vụ `postgresql-gymapp-test`, DB và role `gymapp_test` | Cụm riêng 5444, dịch vụ `postgresql-gymapp-demo`, DB và role `gymapp_demo` |
| Mã chạy | Nhánh đang sửa | Nhãn `kt-yyyy.mm.dd` | Nhãn `demo-yyyy.mm.dd` (cùng commit đã kiểm) |
| Địa chỉ ngoài | Không | Giai đoạn 1: `http://192.168.2.2:3410` qua VPN. Giai đoạn 2: `https://mq-test.vival.vn` | Giai đoạn 1: `http://192.168.2.2:3420` qua VPN. Giai đoạn 2: `https://mq-demo.vival.vn` |
| Dữ liệu | Dữ liệu mẫu (seed) | Mốc sạch, khôi phục sau mỗi đợt | Mốc demo, khôi phục sau mỗi buổi |

Không trùng Vival Suite: Suite dùng cổng app 3000/3100/3200, PostgreSQL 5433/5434, role `vivalsuite_*`, tác vụ
"VivalSuite - …", thư mục `C:\VivalSuite`. Tham số GymApp nằm ở một chỗ: hai bảng đầu `scripts/may-chu/chung.psm1`.
Tên miền phụ do Giám đốc chốt 20/12/2026.

CSDL: máy sinh viên vẫn dùng SQLite (`DATABASE_URL="file:./dev.db"`); máy chủ dùng PostgreSQL (`DATABASE_URL="postgresql://…"`).
Prisma tự chọn schema theo `DATABASE_URL` (`prisma.config.ts`): `prisma/postgresql/schema.prisma` sinh từ `prisma/schema.prisma`
bằng `npm run db:pg-schema`, migration PostgreSQL ở `prisma/postgresql/migrations`. Sửa mô hình dữ liệu thì phải tạo
migration cho cả hai (xem cuối tài liệu).

Tài khoản Windows (theo phương án chung của máy chủ):

| Tài khoản | Loại | Dùng cho |
| --- | --- | --- |
| QuanTri | Administrator | Cài phần mềm, tạo cụm PostgreSQL, đăng ký tác vụ, tường lửa. UAC hỏi mật khẩu |
| A | Standard | MISA SME. Không tắt được máy, không đọc được `C:\GymApp` |
| B | Standard | Phát triển: mã nguồn, Claude desktop, git. Luôn đăng nhập, chỉ khóa màn hình (Win+L) |
| svcvival | Standard, không đăng nhập màn hình | Chạy TEST, DEMO của mọi app khi máy khởi động; không đọc được dữ liệu MISA |

Trong hướng dẫn: `192.168.1.10` là ví dụ IP LAN của NAS, tài khoản B trên máy chủ LEHONG có tên đăng nhập `QM`, tài khoản quản trị là `Quantri`. Thay bằng giá trị thật.

## Bước 1. Tài khoản và chính sách máy (QuanTri)

Nếu dự án Suite đã làm bước này thì bỏ qua 1–3, chỉ chạy các lệnh ở ý 4 còn thiếu.

1. Settings > Accounts > Family & other users: tạo **QuanTri** loại Administrator, mật khẩu mạnh.
2. Đổi **A** và **B** sang Standard.
3. Cho A làm thử một ngày (chứng từ, sao lưu MISA, ký hóa đơn điện tử); việc nào hỏi mật khẩu quản trị thì nhập QuanTri.
4. Sau bước 3 (cần mã nguồn), PowerShell "Run as administrator":

```powershell
cd F:\Projects\GymApp\scripts\may-chu
powershell -ExecutionPolicy Bypass -File .\chinh-sach-may.ps1 -NguonDien
powershell -ExecutionPolicy Bypass -File .\chinh-sach-may.ps1 -CapNhat
powershell -ExecutionPolicy Bypass -File .\chinh-sach-may.ps1 -TatMay
powershell -ExecutionPolicy Bypass -File .\chinh-sach-may.ps1
```

`-TatMay` chỉ để Administrators tắt, khởi động lại máy, và bỏ nút tắt máy ở màn hình đăng nhập; `-NguonDien` làm nút
nguồn không tắt máy. Hoàn tác: `-KhoiPhucTatMay`. BIOS: "Restore on AC power loss" = bật lại.
UltraViewer: bật danh sách trắng, chỉ ID máy của Giám đốc.

## Bước 2. Cài nền tảng (B, bộ cài hỏi QuanTri)

| Phần mềm | Phiên bản | Ghi chú |
| --- | --- | --- |
| Git for Windows | bản mới nhất | Dùng chung với Suite |
| Node.js | bản LTS mới nhất (≥ 22), .msi x64 | Dùng chung với Suite. Next.js 16 cần Node ≥ 20.9 |
| PostgreSQL | bản Suite đang dùng (bộ cài EDB) | Cổng 5432, không cài Stack Builder |

Nếu Suite đã cài thì không cài lại. Thêm PostgreSQL vào PATH máy (PowerShell "Run as administrator"; sửa số phiên bản thư mục):

```powershell
$p = [Environment]::GetEnvironmentVariable('Path', 'Machine')
[Environment]::SetEnvironmentVariable('Path', "$p;C:\Program Files\PostgreSQL\18\bin", 'Machine')
```

Mở PowerShell **thường** mới ở phiên B, kiểm: `git --version`, `node --version`, `npm --version`, `psql --version`.

## Bước 3. Mã nguồn vào B

```powershell
New-Item -ItemType Directory -Force -Path F:\Projects
git clone https://github.com/vivalsystems/gym-MQ.git F:\Projects\GymApp
icacls F:\Projects\GymApp /inheritance:r /grant:r "${env:USERNAME}:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F"
```

Dùng token GitHub chi tiết (fine-grained) chỉ cho repo này, hạn 90 ngày. Dòng `icacls` làm thư mục DEV chỉ B, quản trị,
hệ thống đọc được (SID thay tên nhóm để chạy được trên Windows bản địa hóa). Quay lại bước 1 ý 4 nếu chưa chạy.

## Bước 4. Tài khoản dịch vụ và thư mục C:\GymApp (QuanTri)

```powershell
cd F:\Projects\GymApp\scripts\may-chu
powershell -ExecutionPolicy Bypass -File .\dich-vu.ps1 -ChuanBi -TaiKhoanB QM
```

Tạo `svcvival` nếu chưa có (Suite đã tạo thì dùng chung, không hỏi mật khẩu), tạo `C:\GymApp` **bỏ kế thừa quyền từ C:\**:
mặc định mọi tài khoản đăng nhập (kể cả A) được sửa thư mục mới tạo ở gốc ổ C, nghĩa là đọc được `.env` có mật khẩu DB.

Kiểm tài khoản dịch vụ không đọc được dữ liệu MISA (thay đường dẫn thư mục dữ liệu MISA thật):

```powershell
powershell -ExecutionPolicy Bypass -File .\chinh-sach-may.ps1 -KiemMisa -ThuMucMisa D:\MISA
```

Nếu báo "CÓ thể đọc được", chạy lại với `-ChanMisa` (thêm quyền Deny đọc cho `svcvival`, không đổi quyền của A).

## Bước 5. Bản DEV (B, PowerShell thường)

```powershell
cd F:\Projects\GymApp
powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\dung-dev.ps1
npx next dev -p 3400
```

Script hỏi mật khẩu postgres của cụm 5432 một lần, tạo role và DB `gymapp_dev`, `.env`, `npm ci`, migrate, dữ liệu mẫu.
Mở `http://localhost:3400`, đăng nhập `admin` / `123456` (chỉ DEV giữ mật khẩu demo).

## Bước 6. Bản TEST và DEMO

QuanTri, "Run as administrator": tạo hai cụm PostgreSQL (mỗi lệnh hỏi đặt mật khẩu postgres của cụm, lưu vào trình quản lý mật khẩu):

```powershell
cd F:\Projects\GymApp\scripts\may-chu
powershell -ExecutionPolicy Bypass -File .\pg-cum.ps1 -Ban test
powershell -ExecutionPolicy Bypass -File .\pg-cum.ps1 -Ban demo
```

B, PowerShell thường (lần đầu dùng nhãn `main`):

```powershell
cd F:\Projects\GymApp
powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\dung-ban.ps1 -Ban test -Nhan main
powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\dung-ban.ps1 -Ban demo -Nhan main
```

Giai đoạn 1 (Giám đốc chốt 20/12/2026): máy demo, tester vào **qua VPN** của LEHONG, mở thẳng `http://192.168.2.2:3420`
(DEMO) hoặc `:3410` (TEST); không cần DNS, chứng chỉ, reverse proxy. Không có `-TenMien` thì `.env` đặt `COOKIE_SECURE=false`
(trình duyệt không lưu cookie cờ Secure trên http). Giai đoạn 2, khi có tên miền HTTPS qua NAS: dựng với
`-TenMien mq-test.vival.vn -NasIp <IP NAS>`, hoặc sửa `.env` của bản đã dựng (`APP_HOST`, `TRUSTED_PROXY_IPS`,
`COOKIE_SECURE=true`) rồi `nang-ban.ps1` để build lại.

Mỗi lệnh hỏi: mật khẩu MỚI cho các tài khoản demo của bản đó (ít nhất 10 ký tự; thay `123456` vì bản này ra internet),
rồi mật khẩu postgres của cụm. Chạy 3–6 phút: clone, `.env` riêng, `npm ci`, migrate, dữ liệu mẫu, đặt mật khẩu demo, build,
chụp mốc sạch vào `C:\GymApp\moc\<bản>`.

## Bước 7. Tài khoản cho tester, mốc sạch

Bản TEST/DEMO có sẵn các tài khoản mẫu `admin`, `letan`, `ketoan`, `pt1`… với mật khẩu đặt ở bước 6. Giao tester tài khoản
theo vai trò cần kiểm; tạo tài khoản riêng ở trang Nhân viên nếu cần, rồi chụp lại mốc:

```powershell
powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\moc.ps1 -Ban test -Chup
```

## Bước 8. Chạy thường trực và tường lửa (QuanTri)

> **LEHONG (20/12/2026): MISA SME đang phục vụ kế toán qua VPN, ưu tiên tuyệt đối.** Không bật tường lửa, không chạy
> `-TuongLua` cho tới khi Giám đốc duyệt danh sách luật cho MISA (SQL Server cho 192.168.2.0/24, VPN 443/992/1194/5555,
> khóa bản quyền 1947) và chọn giờ không ai làm MISA, có sẵn lệnh hoàn tác `Set-NetFirewallProfile -Enabled False`.
> Giai đoạn 1 chạy được khi tường lửa tắt: chỉ đăng ký tác vụ (hai lệnh `-Install` và lệnh xem trạng thái).

```powershell
cd F:\Projects\GymApp\scripts\may-chu
powershell -ExecutionPolicy Bypass -File .\dich-vu.ps1 -Ban test -Install
powershell -ExecutionPolicy Bypass -File .\dich-vu.ps1 -Ban demo -Install
powershell -ExecutionPolicy Bypass -File .\chinh-sach-may.ps1 -TuongLua -VpnDaiIp 192.168.2.0/24
powershell -ExecutionPolicy Bypass -File .\dich-vu.ps1
```

Mỗi lệnh `-Install` hỏi mật khẩu `svcvival`, chờ app lên và kiểm trang `/login`; nếu chưa lên, script in mã lỗi tác vụ và
giải nghĩa (thiếu quyền "Log on as a batch job", sai mật khẩu). Dòng cuối in trạng thái tác vụ và cổng của ba bản.
`-VpnDaiIp`: dải IP mà VPN cấp cho máy kết nối vào (ví dụ trên là LAN, khi VPN bắc cầu vào LAN; kiểm lại dải thật), mở cổng DEV, TEST, DEMO cho dải đó. Giai đoạn 2 thêm `-NasIp <IP NAS>` để NAS vào TEST, DEMO. Luật chỉ có tác dụng khi tường lửa Windows **bật**; trên LEHONG tường lửa đang tắt, bật lên phải kèm luật cho VPN server, MISA, khóa bản quyền (làm riêng, có duyệt).

Tác vụ chạy `C:\GymApp\bin\chay-ban.ps1` → `node server.mjs`: tự chạy lại nếu app chết, nhật ký ở `C:\GymApp\test\logs`.
Nếu Windows hiện hộp thoại "cho phép node.exe qua tường lửa": bấm **Cancel**, rồi chạy lại lệnh `-TuongLua` (lệnh này gỡ cả
luật Allow lẫn luật Block mà hộp thoại tạo ra).

Ghi chú: phương án ghi "TEST và DEMO chạy dạng dịch vụ Windows"; script dùng Task Scheduler (chạy khi máy khởi động, không
cần đăng nhập, tự chạy lại) như Suite, không cài thêm công cụ dịch vụ (NSSM, WinSW). Đổi sang dịch vụ thật nếu dự án Suite chốt.

## Bước 9. Tên miền phụ, reverse proxy (giai đoạn 2), sao lưu ra NAS

1. **DNS**: bản ghi A `mq-test`, `mq-demo` trỏ về IP tĩnh (cùng IP của vival.vn).
2. **Chứng chỉ** (DSM > Control Panel > Security > Certificate > Add > Let's Encrypt) cho hai tên miền.
3. **Reverse proxy** (DSM > Control Panel > Login Portal > Advanced > Reverse Proxy > Create):
   - `mq-test.vival.vn` HTTPS 443, bật HSTS → HTTP, IP LAN máy chủ, cổng **3410**.
   - `mq-demo.vival.vn` HTTPS 443, bật HSTS → HTTP, IP LAN máy chủ, cổng **3420**.
   - Custom Header: Create > WebSocket. DSM gửi X-Forwarded-For; `server.mjs` chỉ tin khi kết nối đến từ `TRUSTED_PROXY_IPS`
     (IP NAS trong `.env`), lấy phần tử cuối do NAS thêm vào; nguồn khác thì xóa các header X-Forwarded-* giả.
   - Tester có IP cố định: Access Control Profile chỉ cho IP đó, gắn vào luật TEST. Gắn chứng chỉ cho từng luật.
   - Mở lại `https://vival.vn` ngay sau khi lưu để chắc WordPress không bị ảnh hưởng.
   - Nếu đăng nhập báo lỗi "Invalid Server Actions request": proxy không chuyển đúng Host; `APP_HOST` trong `.env` đã khai
     tên miền, kiểm lại chính tả rồi `nang-ban.ps1` (build lại).
4. **Thư mục sao lưu NAS**: thư mục chia sẻ `VivalBackup`, thư mục con `gymapp`; người dùng NAS chỉ có quyền ghi thư mục
   này. Phiên B lưu thông tin đăng nhập NAS: `cmdkey /add:192.168.1.10 /user:vivalbackup /pass`. Cloud Sync một chiều
   `VivalBackup/gymapp` → Google Drive.
5. **Lịch sao lưu** (QuanTri; hỏi tài khoản và mật khẩu Windows của B):

```powershell
powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\dich-vu.ps1 -SaoLuu -Install -Nas \\192.168.1.10\VivalBackup\gymapp
Start-ScheduledTask -TaskName "GymApp - Sao luu DB hang ngay"
```

Kiểm: `C:\GymApp\sao-luu\sao-luu.log` không báo LỖI, có tệp mới trong `\\192.168.1.10\VivalBackup\gymapp\test`. Mã 3 = tác
vụ nền không dùng được thông tin `cmdkey` (**chưa kiểm**), báo lại luồng.

## Kiểm tra cuối

| # | Kiểm | Cách kiểm | Đạt khi |
| --- | --- | --- | --- |
| 1 | Tự lên sau khởi động lại | QuanTri khởi động lại, không đăng nhập ai, chờ 3 phút, mở `https://mq-test.vival.vn` từ điện thoại 4G | Trang đăng nhập hiện |
| 2 | Mật khẩu demo đã đổi | Đăng nhập `admin` / `123456` ở TEST | Bị từ chối |
| 3 | DEMO | Mở `https://mq-demo.vival.vn` | Trang đăng nhập hiện |
| 4 | vival.vn, Suite | Mở `https://vival.vn` và tên miền của Suite (nếu đã có) | Như trước |
| 5 | Chặn cổng | Từ máy khác trong LAN mở `http://IP-máy-chủ:3410` và `:3400` | Không vào được |
| 6 | Giả mạo IP | Xem `C:\GymApp\test\logs\app-*.log` sau một lần đăng nhập sai qua tên miền | `ip=` là IP thật của người dùng |
| 7 | A không đọc được | Đăng nhập A, mở `C:\GymApp\test` | Bị từ chối truy cập |
| 8 | A không tắt được máy | Đăng nhập A, mở nút nguồn; khóa màn hình xem góc dưới phải | Không có Shut down/Restart |
| 9 | Sao lưu | Sáng hôm sau xem `\\NAS\VivalBackup\gymapp` và Drive | Có bản mới, `.sha256` đi kèm |
| 10 | Tắt, bật DEMO | `dich-vu.ps1 -Ban demo -Disable`, rồi `dich-vu.ps1` | Cổng 3420 "tắt" (không còn node sót) |

Gửi kết quả bảng này và các lỗi gặp phải vào luồng; lỗi script ghi vào GYM-TK-08a.

## Nâng bản

```powershell
cd F:\Projects\GymApp
git fetch origin
git tag kt-2026.12.22 origin/main
git push origin kt-2026.12.22
powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\nang-ban.ps1 -Ban test -Nhan kt-2026.12.22
```

Tester kiểm đạt: `git tag demo-2026.12.23 kt-2026.12.22`, `git push origin demo-2026.12.23`, rồi `nang-ban.ps1 -Ban demo
-Nhan demo-2026.12.23` ngoài giờ demo. Script dừng bản qua tệp cờ `DUNG.co`, đổi mã, `npm ci`, migrate (giữ dữ liệu), build,
chạy lại, kiểm `/login`. Nhãn đang chạy ở `BAN_DANG_CHAY.txt`.

## Sau mỗi đợt kiểm thử, mỗi buổi demo

```powershell
powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\moc.ps1 -Ban test -KhoiPhuc
```

Gõ `GHI DE` để xác nhận. Khôi phục xóa mọi bảng của role bản đó (kể cả bảng do migration mới tạo) rồi nạp mốc. Sau khi
nâng bản có migration mới, chụp mốc mới (`-Chup`).

## Sửa mô hình dữ liệu (cho người phát triển)

1. Sửa `prisma/schema.prisma` (nguồn chuẩn).
2. SQLite: `npx prisma migrate dev --name ten_thay_doi` trên máy có `DATABASE_URL="file:./dev.db"`.
3. PostgreSQL: `npm run db:pg-schema`, rồi ở DEV máy chủ (`DATABASE_URL` PostgreSQL) `npx prisma migrate dev --name ten_thay_doi`.
4. `npm run db:pg-check` phải báo khớp trước khi gộp.

## Tắt, gỡ

- Tạm tắt DEMO: `dich-vu.ps1 -Ban demo -Disable` (QuanTri); bật lại `-Enable`.
- Gỡ một bản: `dich-vu.ps1 -Ban demo -Remove`, `pg-cum.ps1 -Ban demo -Remove`; xóa `C:\GymApp\demo`, `C:\GymApp\pgdata\demo`
  nếu chắc chắn; xóa luật reverse proxy trên DSM.
- Gỡ lịch sao lưu: `dich-vu.ps1 -SaoLuu -Remove`. Hoàn tác chính sách tắt máy: `chinh-sach-may.ps1 -KhoiPhucTatMay`.
