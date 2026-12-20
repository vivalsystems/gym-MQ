# Nâng bản TEST hoặc DEMO của GymApp lên một nhãn git (docs/trien-khai/may-chu-win10.md mục "Nâng bản").
# Chạy bằng tài khoản B, PowerShell THƯỜNG. Mất khoảng 3-5 phút, chủ yếu là build.
#
# Quy trình nhãn: commit đã gộp main -> gắn nhãn kt-yyyy.mm.dd -> nâng TEST; tester kiểm đạt -> gắn nhãn
# demo-yyyy.mm.dd trên CÙNG commit -> nâng DEMO (ngoài giờ có lịch demo).
#   cd C:\Projects\GymApp
#   powershell -ExecutionPolicy Bypass -File .\scripts\may-chu\nang-ban.ps1 -Ban test -Nhan kt-2026.12.22
# Dữ liệu giữ nguyên (chỉ chạy migration mới, KHÔNG nạp lại dữ liệu mẫu). Hỏng giữa chừng: xem BAN_TRUOC.txt,
# chạy lại với nhãn trước; nếu migration của nhãn mới đã chạy thì moc.ps1 -KhoiPhuc trước khi quay về nhãn cũ.

param(
  [Parameter(Mandatory = $true)][ValidateSet('test', 'demo')][string]$Ban,
  [Parameter(Mandatory = $true)][string]$Nhan
)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
Assert-KhongQuanTri
if ($Nhan -notmatch '^(kt|demo)-\d{4}\.\d{2}\.\d{2}(\.\d+)?$') { throw 'Nhãn dạng kt-2026.12.22 hoặc demo-2026.12.22 (thêm .2 nếu nhiều lần trong ngày)' }
if ($Ban -eq 'demo' -and $Nhan -notmatch '^demo-') { throw 'Bản DEMO chỉ nâng lên nhãn demo-*' }
$b = Get-Ban $Ban
$dir = $b.ThuMuc
Set-Location $dir

Invoke-Buoc 'git fetch' { git fetch --tags --force origin }
& git rev-parse -q --verify "refs/tags/$Nhan" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Không có nhãn $Nhan trên GitHub" }
if (Test-Path 'BAN_DANG_CHAY.txt') { Copy-Item 'BAN_DANG_CHAY.txt' 'BAN_TRUOC.txt' -Force }

Write-Host "== dừng bản $Ban"
Stop-Ban $Ban
try {
  Invoke-Buoc "checkout $Nhan" { git checkout --detach "refs/tags/$Nhan" }
  Invoke-Buoc 'npm ci' { npm ci }
  Invoke-Buoc 'migrate' { npx prisma migrate deploy }
  Invoke-Buoc 'build' { npm run build }
  Set-Content -Path 'BAN_DANG_CHAY.txt' -Value "$Nhan $(git rev-parse --short HEAD) $(Get-Date -Format 'dd/MM/yyyy HH:mm')" -Encoding utf8
} catch {
  Write-Host "LỖI: $($_.Exception.Message)"
  Write-Host "Bản $Ban đang DỪNG. Quay về nhãn trước: xem BAN_TRUOC.txt, chạy lại script với nhãn đó (nếu migration đã chạy thì moc.ps1 -KhoiPhuc trước)."
  exit 1
}

Write-Host "== chạy lại bản $Ban"
Start-Ban $Ban
Test-TrangKiem $Ban
Write-Host "XONG: bản $Ban chạy nhãn $Nhan ở cổng $($b.CongApp). Báo tester nhãn này để ghi vào phiếu lỗi."
