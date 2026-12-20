# Sao lưu DB của các bản GymApp (DEV, TEST, DEMO) ra thư mục máy và thư mục chia sẻ NAS (docs/trien-khai/may-chu-win10.md bước 9).
# Tác vụ "GymApp - Sao luu DB hang ngay" chạy script này dưới tài khoản B (đọc được .env của cả ba bản).
# Chạy tay để kiểm (phiên B, PowerShell thường):
#   powershell -ExecutionPolicy Bypass -File C:\GymApp\bin\sao-luu.ps1 -Nas \\192.168.1.10\VivalBackup\gymapp
# Tệp: C:\GymApp\sao-luu\<bản>\<db>_yyyyMMdd-HHmmss.dump + .sha256, giữ $GiuNgay ngày ở máy; chép sang <Nas>\<bản>\.
# NAS tự xóa bản cũ (Recycle Bin, Snapshot) và đồng bộ lên Drive (Cloud Sync), không do script này.
# Mã thoát: 0 đạt; 2 có bản sao lưu lỗi; 3 không với tới thư mục NAS (bản ở máy vẫn có).

param([string]$Nas = '', [int]$GiuNgay = 14)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
$app = Get-App
$goc = Join-Path $app.Goc 'sao-luu'
New-Item -ItemType Directory -Force -Path $goc | Out-Null
$log = Join-Path $goc 'sao-luu.log'
function Ghi([string]$s) { $l = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $s"; Write-Host $l; Add-Content -LiteralPath $log -Value $l -Encoding utf8 }

$ma = 0
$moi = @()
foreach ($ban in @('dev', 'test', 'demo')) {
  $b = Get-Ban $ban
  if (-not (Test-Path (Join-Path $b.ThuMuc '.env'))) { Ghi "Bỏ qua bản $ban (chưa dựng)"; continue }
  try {
    $u = Get-DbUrl (Read-EnvFile $b.ThuMuc)
    $f = Join-Path (Join-Path $goc $ban) ("$($u.Db)_" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
    Invoke-PgDump $u $f
    Ghi "Đã sao lưu $ban -> $f ($([math]::Round((Get-Item $f).Length / 1KB)) KB)"
    $moi += @{ Ban = $ban; File = $f }
    Get-ChildItem (Join-Path $goc $ban) -Filter '*.dump' | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$GiuNgay) } | ForEach-Object {
      Remove-Item -LiteralPath $_.FullName, "$($_.FullName).sha256" -Force -ErrorAction SilentlyContinue
    }
  } catch { Ghi "LỖI sao lưu $ban`: $($_.Exception.Message)"; $ma = 2 }
}

if ($Nas) {
  if (-not (Test-Path -LiteralPath $Nas)) {
    Ghi "LỖI: không với tới $Nas (thông tin đăng nhập NAS: cmdkey trong phiên B). Bản sao lưu vẫn ở $goc."
    exit 3
  }
  foreach ($m in $moi) {
    try {
      $dich = Join-Path $Nas $m.Ban
      New-Item -ItemType Directory -Force -Path $dich | Out-Null
      Copy-Item -LiteralPath $m.File, "$($m.File).sha256" -Destination $dich -Force
      $h1 = (Get-FileHash -Algorithm SHA256 -LiteralPath $m.File).Hash
      $h2 = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $dich (Split-Path $m.File -Leaf))).Hash
      if ($h1 -ne $h2) { throw 'sha256 bản trên NAS không khớp' }
      Ghi "Đã chép sang $dich (sha256 khớp)"
    } catch { Ghi "LỖI chép $($m.Ban) sang NAS: $($_.Exception.Message)"; $ma = 2 }
  }
}
exit $ma
