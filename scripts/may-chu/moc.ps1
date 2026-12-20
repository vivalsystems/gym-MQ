# Chụp hoặc khôi phục "mốc sạch" dữ liệu của bản TEST, DEMO (docs/trien-khai/may-chu-win10.md bước 7, mục "Sau mỗi đợt").
# Chạy bằng tài khoản B, PowerShell THƯỜNG.
#   powershell -ExecutionPolicy Bypass -File C:\Projects\GymApp\scripts\may-chu\moc.ps1 -Ban test -Chup
#   powershell -ExecutionPolicy Bypass -File C:\Projects\GymApp\scripts\may-chu\moc.ps1 -Ban test -KhoiPhuc
# Mốc lưu ở C:\GymApp\moc\<bản>\moc-yyyyMMdd-HHmmss.dump; -KhoiPhuc dùng mốc mới nhất (hoặc -File chỉ định).
# Khôi phục GHI ĐÈ toàn bộ dữ liệu của bản đó (kể cả tài khoản, mật khẩu đổi sau mốc).

param(
  [Parameter(Mandatory = $true)][ValidateSet('test', 'demo')][string]$Ban,
  [switch]$Chup, [switch]$KhoiPhuc, [string]$File = ''
)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
$app = Get-App
$b = Get-Ban $Ban
$u = Get-DbUrl (Read-EnvFile $b.ThuMuc)
$mocDir = Join-Path $app.Goc "moc\$Ban"

if ($Chup) {
  $f = Join-Path $mocDir ("moc-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
  Invoke-PgDump $u $f
  Write-Host "Đã chụp mốc: $f"
  exit 0
}
if ($KhoiPhuc) {
  if (-not $File) {
    $m = Get-ChildItem $mocDir -Filter 'moc-*.dump' -File -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
    if (-not $m) { throw "Chưa có mốc nào trong $mocDir; chạy -Chup trước." }
    $File = $m.FullName
  }
  if (-not (Test-Path -LiteralPath $File)) { throw "Không thấy $File" }
  $ok = Read-Host "Ghi đè toàn bộ dữ liệu bản $Ban bằng $File? Gõ GHI DE để tiếp tục"
  if ($ok -ne 'GHI DE') { Write-Host 'Đã hủy.'; exit 0 }
  $dangChay = Test-CongMo $b.CongApp
  if ($dangChay) { Stop-Ban $Ban }
  try { Restore-Dump $u $File } finally { if ($dangChay) { Start-Ban $Ban } }
  Write-Host "Đã khôi phục bản $Ban về $File."
  exit 0
}
Write-Host 'Dùng -Chup hoặc -KhoiPhuc.'
