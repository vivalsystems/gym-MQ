# Hàm và tham số dùng chung cho script máy chủ Windows 10 của GymApp (docs/trien-khai/may-chu-win10.md).
# Viết cho Windows PowerShell 5.1 (có sẵn trên Windows 10): không dùng ??, ?:, &&, ||.
# Chuyển từ scripts/may-chu của vivalsystems/vival-suite (PR #100), đã sửa các lỗi ghi ở
# docs/trien-khai/loi-script-suite.md. Muốn dùng cho app khác: chỉ sửa hai bảng $script:App và $script:CacBan.

# ---- Tham số riêng của app (không trùng Vival Suite: cổng 3000/3100/3200, PostgreSQL 5433/5434, role vivalsuite_) ----
$script:App = @{
  Ten        = 'GymApp'                      # tiền tố tên tác vụ, luật tường lửa
  Goc        = 'C:\GymApp'                   # gốc của TEST, DEMO, pgdata, mốc, sao lưu (ACL riêng, xem dich-vu.ps1 -ChuanBi)
  Repo       = 'https://github.com/vivalsystems/gym-management-webapp.git'
  TaiKhoanDv = 'svcvival'                    # tài khoản dịch vụ dùng chung cho các app trên máy chủ
  TrangKiem  = '/login'                      # trang trả 200 khi app đã lên
}
$script:CacBan = @{
  dev  = @{ ThuMuc = 'C:\Projects\GymApp'; CongApp = 3400; CongPg = 5432; Db = 'gymapp_dev';  Role = 'gymapp_dev';  DichVuPg = '' }
  test = @{ ThuMuc = 'C:\GymApp\test';     CongApp = 3410; CongPg = 5443; Db = 'gymapp_test'; Role = 'gymapp_test'; DichVuPg = 'postgresql-gymapp-test' }
  demo = @{ ThuMuc = 'C:\GymApp\demo';     CongApp = 3420; CongPg = 5444; Db = 'gymapp_demo'; Role = 'gymapp_demo'; DichVuPg = 'postgresql-gymapp-demo' }
}
# SID nhóm có sẵn: dùng SID thay tên để chạy được cả trên Windows bản địa hóa.
$script:SidAdmins = '*S-1-5-32-544'
$script:SidSystem = '*S-1-5-18'

function Get-App { return $script:App }
function Get-Ban([string]$ban) {
  if (-not $script:CacBan.ContainsKey($ban)) { throw "Bản không hợp lệ: '$ban' (dev, test, demo)" }
  return $script:CacBan[$ban]
}
function Get-TenTask([string]$ban) { return "$($script:App.Ten) - Ban $($ban.ToUpper())" }
function Get-TenTaskSaoLuu { return "$($script:App.Ten) - Sao luu DB hang ngay" }

function Test-QuanTri {
  $p = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
function Assert-QuanTri { if (-not (Test-QuanTri)) { throw 'Cần mở PowerShell bằng "Run as administrator" (tài khoản QuanTri).' } }
function Assert-KhongQuanTri {
  if (Test-QuanTri) { throw 'Chạy lệnh này ở PowerShell THƯỜNG của tài khoản B (không "Run as administrator"), để tệp do B sở hữu.' }
}

# Chạy một lệnh ngoài, dừng nếu mã thoát khác 0.
function Invoke-Buoc([string]$moTa, [scriptblock]$lenh) {
  Write-Host "== $moTa"
  $global:LASTEXITCODE = 0
  & $lenh
  if ($LASTEXITCODE -ne 0) { throw "$moTa lỗi (mã $LASTEXITCODE)" }
}

function Read-EnvFile([string]$thuMuc) {
  $f = Join-Path $thuMuc '.env'
  if (-not (Test-Path $f)) { throw "Không thấy $f" }
  return @(Get-Content $f -Encoding utf8)
}
function Get-EnvValue([string[]]$lines, [string]$name) {
  $l = $lines | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -First 1
  if (-not $l) { return '' }
  return (($l -split '=', 2)[1].Trim()).Trim('"')
}
# Ghi .env mới từ bảng KEY=VALUE, UTF-8 không BOM (Node, Prisma đọc được).
function Write-EnvFile([string]$thuMuc, [System.Collections.Specialized.OrderedDictionary]$giaTri) {
  $f = Join-Path $thuMuc '.env'
  $out = @('# Sinh bởi scripts/may-chu (docs/trien-khai/may-chu-win10.md). Chứa mật khẩu: không chép, không gửi.')
  foreach ($k in $giaTri.Keys) { $out += "$k=`"$($giaTri[$k])`"" }
  [System.IO.File]::WriteAllLines($f, [string[]]$out, (New-Object System.Text.UTF8Encoding($false)))
}

function Get-DbUrl([string[]]$lines) {
  $url = Get-EnvValue $lines 'DATABASE_URL'
  if ($url -notmatch '^postgres(ql)?://([^:/@]+):([^@]+)@([^:/]+)(:(\d+))?/([^?]+)') { throw 'DATABASE_URL không đúng dạng postgresql://user:pass@host:port/db' }
  $port = '5432'; if ($Matches[6]) { $port = $Matches[6] }
  return @{ User = $Matches[2]; Pass = [Uri]::UnescapeDataString($Matches[3]); Host = $Matches[4]; Port = $port; Db = $Matches[7] }
}

function New-MatKhau([int]$len = 32) {
  $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'.ToCharArray()
  $bytes = New-Object byte[] $len
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $alphabet[$_ % $alphabet.Length] })
}

function ConvertFrom-SecureText([Security.SecureString]$s) {
  $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}

function Find-PgBin {
  $c = Get-Command pg_ctl -ErrorAction SilentlyContinue
  if ($c) { return (Split-Path $c.Source -Parent) }
  $d = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue | Sort-Object { [int]($_.Name -replace '\D', '') } -Descending | Select-Object -First 1
  if ($d -and (Test-Path (Join-Path $d.FullName 'bin\pg_ctl.exe'))) { return (Join-Path $d.FullName 'bin') }
  throw 'Không thấy PostgreSQL (pg_ctl). Cài PostgreSQL theo docs/trien-khai/may-chu-win10.md bước 2.'
}

# Tạo (hoặc đặt lại mật khẩu) role ứng dụng và DB do role đó sở hữu. Cần $env:PGPASSWORD = mật khẩu postgres của cụm.
# SQL đưa qua stdin, không qua tham số dòng lệnh (không lộ mật khẩu trong danh sách tiến trình).
function New-RoleDb($b, [string]$matKhauRole) {
  foreach ($v in @($b.Role, $b.Db)) { if ($v -notmatch '^[a-z_][a-z0-9_]*$') { throw "Tên không hợp lệ: $v" } }
  if ($matKhauRole -notmatch '^[A-Za-z0-9]+$') { throw 'Mật khẩu role chỉ gồm chữ, số' }
  $r = $b.Role; $d = $b.Db
  $sql = @"
\set ON_ERROR_STOP on
SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$r') AS need_role \gset
\if :need_role
  CREATE ROLE $r LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '$matKhauRole';
\else
  ALTER ROLE $r LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '$matKhauRole';
\endif
SELECT NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '$d') AS need_db \gset
\if :need_db
  CREATE DATABASE $d OWNER $r ENCODING 'UTF8' TEMPLATE template0;
\endif
REVOKE CONNECT, TEMPORARY ON DATABASE $d FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE $d TO $r;
"@
  $sql | & psql -U postgres -h localhost -p $b.CongPg -d postgres -X -q --no-password
  if ($LASTEXITCODE -ne 0) { throw "psql lỗi khi tạo role $r, DB $d (mã $LASTEXITCODE). Sai mật khẩu postgres?" }
}

# Đọc mật khẩu postgres của cụm một lần, kiểm ngay, đặt vào $env:PGPASSWORD của tiến trình này.
function Set-PgPasswordTuBanPhim($b) {
  $s = Read-Host "Mật khẩu postgres của cụm cổng $($b.CongPg)" -AsSecureString
  $env:PGPASSWORD = ConvertFrom-SecureText $s
  & psql -U postgres -h localhost -p $b.CongPg -d postgres -X -q -At --no-password -c 'SELECT 1' | Out-Null
  if ($LASTEXITCODE -ne 0) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue; throw "Không đăng nhập được postgres ở cổng $($b.CongPg) (sai mật khẩu hoặc cụm chưa chạy)." }
}

# Khôi phục .dump vào DB trong $u. GHI ĐÈ: xóa mọi đối tượng role ứng dụng sở hữu (kể cả bảng sinh sau mốc),
# rồi pg_restore không kèm chủ sở hữu, quyền (role ở máy đích có thể khác tên).
function Restore-Dump($u, [string]$file) {
  $sha = "$file.sha256"
  if (Test-Path -LiteralPath $sha) {
    $want = ((Get-Content -LiteralPath $sha -Raw).Trim() -split '\s+')[0].ToLower()
    $have = (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLower()
    if ($want -ne $have) { throw "sha256 của $file không khớp tệp .sha256" }
    Write-Host 'sha256 khớp.'
  }
  $env:PGPASSWORD = $u.Pass
  try {
    & psql -h $u.Host -p $u.Port -U $u.User -d $u.Db -X -q --no-password -v ON_ERROR_STOP=1 -c 'DROP OWNED BY CURRENT_USER'
    if ($LASTEXITCODE -ne 0) { throw "Không dọn được $($u.Db)" }
    & pg_restore -h $u.Host -p $u.Port -U $u.User -d $u.Db --no-password --no-owner --no-privileges --no-comments --exit-on-error $file
    if ($LASTEXITCODE -ne 0) { throw "pg_restore lỗi (mã $LASTEXITCODE)" }
  } finally { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
}

function Invoke-PgDump($u, [string]$file) {
  New-Item -ItemType Directory -Force -Path (Split-Path $file -Parent) | Out-Null
  $env:PGPASSWORD = $u.Pass
  try {
    & pg_dump -h $u.Host -p $u.Port -U $u.User -d $u.Db -Fc -Z 6 --no-password -f $file
    if ($LASTEXITCODE -ne 0) { throw "pg_dump lỗi (mã $LASTEXITCODE)" }
  } finally { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLower()
  Set-Content -LiteralPath "$file.sha256" -Value "$hash  $(Split-Path $file -Leaf)" -Encoding ascii
}

function Test-CongMo([int]$port) {
  $c = New-Object System.Net.Sockets.TcpClient
  try { $c.Connect('127.0.0.1', $port); return $true } catch { return $false } finally { $c.Close() }
}

# Dừng, chạy lại bản TEST/DEMO qua tệp cờ mà chay-ban.ps1 theo dõi (không cần quyền quản trị).
function Get-TepCo([string]$ban) { return (Join-Path (Get-Ban $ban).ThuMuc 'DUNG.co') }

function Stop-Ban([string]$ban, [int]$choGiay = 60) {
  $b = Get-Ban $ban
  Set-Content -LiteralPath (Get-TepCo $ban) -Value (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') -Encoding ascii
  for ($i = 0; $i -lt $choGiay; $i++) { if (-not (Test-CongMo $b.CongApp)) { return }; Start-Sleep -Seconds 1 }
  throw "Bản $ban vẫn chạy ở cổng $($b.CongApp) sau $choGiay giây (tác vụ chay-ban.ps1 có đang chạy không?)"
}

function Start-Ban([string]$ban, [int]$choGiay = 120) {
  $b = Get-Ban $ban
  Remove-Item -LiteralPath (Get-TepCo $ban) -ErrorAction SilentlyContinue
  for ($i = 0; $i -lt $choGiay; $i++) { if (Test-CongMo $b.CongApp) { return }; Start-Sleep -Seconds 1 }
  throw "Bản $ban chưa lên ở cổng $($b.CongApp) sau $choGiay giây; xem $($b.ThuMuc)\logs và Task Scheduler."
}

function Test-TrangKiem([string]$ban) {
  $b = Get-Ban $ban
  $r = Invoke-WebRequest -Uri "http://localhost:$($b.CongApp)$($script:App.TrangKiem)" -UseBasicParsing -TimeoutSec 60
  if ($r.StatusCode -ne 200) { throw "Trang kiểm trả mã $($r.StatusCode)" }
}

Export-ModuleMember -Function *
