# Tạo cụm PostgreSQL riêng cho bản TEST hoặc DEMO của GymApp (docs/trien-khai/may-chu-win10.md bước 6).
# Mỗi bản một cụm (cổng 5443, 5444; Suite dùng 5433, 5434), dịch vụ Windows "postgresql-gymapp-test/demo" chạy dưới
# NetworkService, chỉ nghe localhost. Bản DEV dùng cụm mặc định của bộ cài (cổng 5432, dùng chung với Suite, DB và role riêng).
#
# PowerShell "Run as administrator" (QuanTri), từng dòng:
#   powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\pg-cum.ps1 -Ban test
#   powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\pg-cum.ps1 -Ban demo
# initdb hỏi mật khẩu postgres của cụm mới hai lần; lưu vào trình quản lý mật khẩu, không ghi ở đâu khác.
# Gỡ: -Remove (dừng, gỡ dịch vụ; thư mục dữ liệu giữ lại, tự xóa nếu chắc chắn).

param([Parameter(Mandatory = $true)][ValidateSet('test', 'demo')][string]$Ban, [switch]$Remove)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
Assert-QuanTri
$app = Get-App
$b = Get-Ban $Ban
$bin = Find-PgBin
$pgRoot = Join-Path $app.Goc 'pgdata'
$data = Join-Path $pgRoot $Ban
$svc = $b.DichVuPg

if ($Remove) {
  if (Get-Service $svc -ErrorAction SilentlyContinue) {
    Stop-Service $svc -ErrorAction SilentlyContinue
    & (Join-Path $bin 'pg_ctl.exe') unregister -N $svc
    Write-Host "Đã gỡ dịch vụ $svc. Dữ liệu còn ở $data."
  } else { Write-Host "Không có dịch vụ $svc." }
  exit 0
}

if (-not (Test-Path $app.Goc)) { throw "Chưa có $($app.Goc); chạy dich-vu.ps1 -ChuanBi trước (đặt quyền thư mục)." }
if (Get-Service $svc -ErrorAction SilentlyContinue) { throw "Dịch vụ $svc đã có. Gỡ bằng -Remove trước nếu muốn tạo lại." }
if (Test-Path (Join-Path $data 'PG_VERSION')) { throw "$data đã có cụm PostgreSQL; không ghi đè." }
if (Test-CongMo $b.CongPg) { throw "Cổng $($b.CongPg) đã có chương trình khác dùng." }
New-Item -ItemType Directory -Force -Path $data | Out-Null
# pgdata: chỉ Administrators, SYSTEM, NetworkService và chính QuanTri; B và svcvival không đọc được tệp dữ liệu.
# Phải cấp riêng cho QuanTri: initdb chạy bằng quyền quản trị tự hạ quyền (restricted token, nhóm Administrators
# chỉ còn deny-only), nên quyền qua nhóm Administrators không đủ để initdb ghi thư mục.
& icacls $pgRoot /inheritance:r /grant:r "$($script:SidAdmins):(OI)(CI)F" "$($script:SidSystem):(OI)(CI)F" 'NT AUTHORITY\NetworkService:(OI)(CI)F' "${env:USERNAME}:(OI)(CI)F" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Không đặt được quyền thư mục pgdata' }

Write-Host "Tạo cụm PostgreSQL cho bản $Ban tại $data (cổng $($b.CongPg)). Nhập mật khẩu postgres của cụm này khi được hỏi."
& (Join-Path $bin 'initdb.exe') -D $data -U postgres -A scram-sha-256 -E UTF8 --pwprompt
if ($LASTEXITCODE -ne 0) { throw "initdb lỗi (mã $LASTEXITCODE)" }

# Cổng riêng, chỉ nghe trên máy này; bật ghi log ra tệp (dịch vụ Windows mặc định chỉ ghi Event Log)
Add-Content -Path (Join-Path $data 'postgresql.conf') -Encoding ascii -Value @(
  '', "# $($app.Ten) ban $Ban (scripts/may-chu/pg-cum.ps1)", "port = $($b.CongPg)", "listen_addresses = 'localhost'",
  'logging_collector = on', "log_directory = 'log'", 'log_rotation_age = 1d', 'log_truncate_on_rotation = on',
  "log_filename = 'postgresql-%a.log'", 'shared_buffers = 128MB')

& (Join-Path $bin 'pg_ctl.exe') register -N $svc -U 'NT AUTHORITY\NetworkService' -D $data -S auto
if ($LASTEXITCODE -ne 0) { throw "pg_ctl register lỗi (mã $LASTEXITCODE)" }
Start-Service $svc
for ($i = 0; $i -lt 20; $i++) { if (Test-CongMo $b.CongPg) { break }; Start-Sleep -Seconds 1 }
if (-not (Test-CongMo $b.CongPg)) { throw "Dịch vụ $svc đã chạy nhưng cổng $($b.CongPg) chưa mở; xem $data\log và Event Viewer > Application" }
Write-Host "Xong: dịch vụ $svc tự chạy khi máy khởi động, cổng $($b.CongPg), chỉ localhost."
