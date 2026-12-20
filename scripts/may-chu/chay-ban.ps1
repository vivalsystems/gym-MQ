# Giữ bản TEST hoặc DEMO của GymApp chạy thường trực (docs/trien-khai/may-chu-win10.md bước 8). Tác vụ Windows
# "GymApp - Ban TEST/DEMO" chạy script này khi máy khởi động, dưới tài khoản dịch vụ, không cần ai đăng nhập.
# dich-vu.ps1 chép script sang C:\GymApp\bin để nâng bản (đổi nhãn git) không làm mất nó.
#
# Vòng lặp: chạy `node server.mjs` (bản production đã build, đọc .env của thư mục bản); tiến trình chết thì 10 giây sau
# chạy lại; có tệp cờ <thư mục bản>\DUNG.co thì dừng node và chờ tới khi tệp cờ bị xóa (nang-ban.ps1, moc.ps1 dùng cờ
# này, không cần quyền quản trị). Nhật ký: <thư mục bản>\logs\app-yyyyMMdd-HHmmss.log, giữ 60 tệp gần nhất.

param([Parameter(Mandatory = $true)][ValidateSet('test', 'demo')][string]$Ban)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
$b = Get-Ban $Ban
$co = Get-TepCo $Ban
$logs = Join-Path $b.ThuMuc 'logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$node = (Get-Command node -ErrorAction Stop).Source
$nhatKy = Join-Path $logs 'chay-ban.log'
function Ghi([string]$s) { Add-Content -LiteralPath $nhatKy -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $s" -Encoding utf8 }

# Dọn node còn sót của lần chạy trước (tác vụ bị dừng giữa chừng không giết tiến trình con): chỉ giết tiến trình
# node.exe đang giữ cổng của bản này.
function Clear-NodeSot {
  $c = Get-NetTCPConnection -LocalPort $b.CongApp -State Listen -ErrorAction SilentlyContinue
  foreach ($pid0 in @($c | Select-Object -ExpandProperty OwningProcess -Unique)) {
    $p = Get-Process -Id $pid0 -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -eq 'node') {
      Ghi "Giết node sót PID $pid0 đang giữ cổng $($b.CongApp)"
      & taskkill /PID $pid0 /T /F | Out-Null
    } elseif ($p) { Ghi "Cổng $($b.CongApp) đang bị $($p.ProcessName) (PID $pid0) chiếm; không giết." }
  }
}

Ghi "Khởi động vòng lặp bản $Ban (node $node)"
while ($true) {
  if (Test-Path $co) { Start-Sleep -Seconds 3; continue }
  Clear-NodeSot
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  Get-ChildItem $logs -Filter 'app-*.log' | Sort-Object Name -Descending | Select-Object -Skip 60 | Remove-Item -Force -ErrorAction SilentlyContinue
  $p = Start-Process -FilePath $node -ArgumentList @('server.mjs') -WorkingDirectory $b.ThuMuc `
    -RedirectStandardOutput (Join-Path $logs "app-$stamp.log") -RedirectStandardError (Join-Path $logs "app-$stamp.err.log") `
    -WindowStyle Hidden -PassThru
  Ghi "Chạy node PID $($p.Id)"
  while (-not $p.HasExited) {
    if (Test-Path $co) { & taskkill /PID $p.Id /T /F | Out-Null; Ghi "Dừng theo tệp cờ"; break }
    Start-Sleep -Seconds 2
  }
  if (-not (Test-Path $co)) { Ghi "node thoát (mã $($p.ExitCode)); chạy lại sau 10 giây"; Start-Sleep -Seconds 10 }
}
