# Dựng bản TEST hoặc DEMO của GymApp lần đầu (docs/trien-khai/may-chu-win10.md bước 6). Chạy bằng tài khoản B,
# PowerShell THƯỜNG, sau khi đã có cụm PostgreSQL của bản đó (pg-cum.ps1) và thư mục C:\GymApp (dich-vu.ps1 -ChuanBi).
#
# Việc script làm: clone repo vào C:\GymApp\<bản>, checkout nhãn; tạo role, DB; tạo .env mới (mật khẩu, khóa phiên
# riêng, không chép từ DEV); npm ci; migrate; nạp dữ liệu mẫu; đặt mật khẩu mới cho mọi tài khoản demo (thay 123456);
# build; chụp mốc sạch. Mật khẩu postgres của cụm hỏi MỘT lần.
#
#   cd F:\Projects\GymApp
#   powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\dung-ban.ps1 -Ban demo -Nhan main
#   powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\dung-ban.ps1 -Ban test -Nhan main -TenMien mq-test.vival.vn -NasIp 192.168.1.10
# -Nhan: nhãn git (kt-yyyy.mm.dd, demo-yyyy.mm.dd) hoặc main.
# Không có -TenMien: người dùng vào thẳng http://IP-máy-chủ:cổng qua VPN, cookie không đặt cờ Secure (COOKIE_SECURE=false).
# Có -TenMien (HTTPS qua reverse proxy NAS): cần cả -NasIp (TRUSTED_PROXY_IPS), cookie Secure.
# Thêm tên miền sau: sửa APP_HOST, TRUSTED_PROXY_IPS, COOKIE_SECURE=true trong .env rồi nang-ban.ps1 (build lại).

param(
  [Parameter(Mandatory = $true)][ValidateSet('test', 'demo')][string]$Ban,
  [string]$Nhan = 'main',
  [string]$TenMien = '',
  [string]$NasIp = ''
)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
Assert-KhongQuanTri
if ($TenMien -and $TenMien -notmatch '^[a-z0-9.-]+$') { throw 'TenMien dạng mq-test.vival.vn' }
if ($TenMien -and -not $NasIp) { throw 'Có -TenMien thì cần -NasIp (IP LAN của NAS làm reverse proxy)' }
if ($NasIp -and $NasIp -notmatch '^\d{1,3}(\.\d{1,3}){3}$') { throw 'NasIp dạng 192.168.1.10' }
$app = Get-App
$b = Get-Ban $Ban
$dir = $b.ThuMuc

if (-not (Test-Path $app.Goc)) { throw "Chưa có $($app.Goc); QuanTri chạy dich-vu.ps1 -ChuanBi trước." }
if (-not (Test-CongMo $b.CongPg)) { throw "Cụm PostgreSQL của bản $Ban (cổng $($b.CongPg)) chưa chạy; QuanTri chạy pg-cum.ps1 -Ban $Ban trước." }
$envFile = Join-Path $dir '.env'
if (Test-Path $envFile) { throw "$envFile đã có: bản $Ban đã dựng. Nâng bản dùng nang-ban.ps1; muốn dựng lại thì đổi tên .env cũ trước." }

# Mật khẩu hỏi trước, để phần chạy lâu phía sau không phải chờ người
$sec = Read-Host "Mật khẩu MỚI cho các tài khoản demo của bản $Ban (admin, letan, ketoan, pt1...; ít nhất 10 ký tự)" -AsSecureString
$matKhauDemo = ConvertFrom-SecureText $sec
if ($matKhauDemo.Length -lt 10) { throw 'Mật khẩu demo phải dài ít nhất 10 ký tự.' }

# 1. Mã nguồn
if (-not (Test-Path (Join-Path $dir '.git'))) { Invoke-Buoc 'git clone' { git clone $app.Repo $dir } }
Set-Location $dir
Invoke-Buoc 'git fetch' { git fetch --tags origin }
if ($Nhan -eq 'main') { Invoke-Buoc 'checkout main' { git checkout --detach origin/main } }
else { Invoke-Buoc "checkout $Nhan" { git checkout --detach "refs/tags/$Nhan" } }

# 2. Role, DB, .env (mật khẩu postgres hỏi một lần)
Set-PgPasswordTuBanPhim $b
try {
  $appPass = New-MatKhau
  Invoke-Buoc "tạo role $($b.Role) và DB $($b.Db)" { New-RoleDb $b $appPass }
  $e = [ordered]@{
    DATABASE_URL      = "postgresql://$($b.Role):$appPass@localhost:$($b.CongPg)/$($b.Db)"
    AUTH_SECRET       = (New-MatKhau 48)
    PORT              = "$($b.CongApp)"
    HOST              = '0.0.0.0'
    TRUSTED_PROXY_IPS = $NasIp
    APP_HOST          = $TenMien
    COOKIE_SECURE     = $(if ($TenMien) { 'true' } else { 'false' })
  }
  Write-EnvFile $dir $e
  Write-Host "Đã tạo $envFile (mật khẩu, khóa mới)."
} finally { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }

# 3. Cài, migrate, dữ liệu mẫu, mật khẩu demo
Invoke-Buoc 'npm ci' { npm ci }
Invoke-Buoc 'migrate' { npx prisma migrate deploy }
Invoke-Buoc 'nạp dữ liệu mẫu' { npx tsx prisma/seed.ts }
$env:GYM_MAT_KHAU_MOI = $matKhauDemo
try { Invoke-Buoc 'đặt mật khẩu demo' { npx tsx scripts/doi-mat-khau.ts --tat-ca } }
finally { Remove-Item Env:\GYM_MAT_KHAU_MOI -ErrorAction SilentlyContinue; $matKhauDemo = $null }

# 4. Build bản production
Invoke-Buoc 'build' { npm run build }
New-Item -ItemType Directory -Force -Path (Join-Path $dir 'logs') | Out-Null
Set-Content -Path (Join-Path $dir 'BAN_DANG_CHAY.txt') -Value "$Nhan $(git rev-parse --short HEAD) $(Get-Date -Format 'dd/MM/yyyy HH:mm')" -Encoding utf8

# 5. Mốc sạch
$u = Get-DbUrl (Read-EnvFile $dir)
$f = Join-Path (Join-Path $app.Goc "moc\$Ban") ("moc-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
Invoke-PgDump $u $f
Write-Host "Đã chụp mốc sạch: $f"

Write-Host ''
Write-Host "XONG bản $Ban ($Nhan). Tiếp theo: QuanTri chạy dich-vu.ps1 -Ban $Ban -Install (bước 8)."
