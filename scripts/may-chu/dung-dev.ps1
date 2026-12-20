# Dựng bản DEV của GymApp trên máy chủ (docs/trien-khai/may-chu-win10.md bước 5). Chạy bằng tài khoản B, PowerShell
# THƯỜNG, ở E:\Projects\GymApp (đã git clone):
#   cd E:\Projects\GymApp
#   powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\dung-dev.ps1
#
# Việc script làm: tạo .env (role gymapp_dev, mật khẩu và khóa phiên mới); tạo role, DB gymapp_dev trên cụm mặc định
# (cổng 5432, dùng chung với Vival Suite DEV, role và DB riêng); npm ci; migrate; nạp dữ liệu mẫu.
# Mật khẩu postgres của cụm 5432 hỏi MỘT lần, chỉ nằm trong biến môi trường của tiến trình này.
# Sau script: npx next dev -p 3400  (mở http://localhost:3400, tài khoản demo admin / 123456).

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
Assert-KhongQuanTri
$b = Get-Ban 'dev'
$dir = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if ($dir -ne $b.ThuMuc) { throw "Repo DEV phải ở $($b.ThuMuc) (đang ở $dir)" }
Set-Location $dir

$envFile = Join-Path $dir '.env'
if (Test-Path $envFile) { throw "$envFile đã có; không ghi đè. Đổi tên tệp cũ nếu muốn dựng lại." }
if (-not (Test-CongMo $b.CongPg)) { throw "PostgreSQL cổng $($b.CongPg) chưa chạy (cài theo bước 2)." }

Set-PgPasswordTuBanPhim $b
try {
  $appPass = New-MatKhau
  Invoke-Buoc "tạo role $($b.Role) và DB $($b.Db)" { New-RoleDb $b $appPass }
  $e = [ordered]@{
    DATABASE_URL = "postgresql://$($b.Role):$appPass@localhost:$($b.CongPg)/$($b.Db)"
    AUTH_SECRET  = (New-MatKhau 48)
  }
  Write-EnvFile $dir $e
  Write-Host "Đã tạo $envFile."
} finally { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }

Invoke-Buoc 'npm ci' { npm ci }
Invoke-Buoc 'migrate' { npx prisma migrate deploy }
Invoke-Buoc 'nạp dữ liệu mẫu' { npx tsx prisma/seed.ts }
Write-Host ''
Write-Host "XONG bản DEV. Chạy: npx next dev -p $($b.CongApp)   rồi mở http://localhost:$($b.CongApp)"
