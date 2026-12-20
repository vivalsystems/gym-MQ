# Cấu hình bảo vệ máy chủ Windows 10 (docs/trien-khai/may-chu-win10.md bước 1, 8). PowerShell "Run as administrator"
# (QuanTri), từng dòng, mỗi dòng một việc. Các việc -NguonDien, -CapNhat, -TatMay là của cả MÁY (dùng chung mọi app);
# -TuongLua chỉ đặt luật cho cổng của GymApp.
#   chinh-sach-may.ps1 -NguonDien
#   chinh-sach-may.ps1 -CapNhat
#   chinh-sach-may.ps1 -TatMay
#   chinh-sach-may.ps1 -TuongLua [-NasIp 192.168.1.10] [-VpnDaiIp 10.8.0.0/24]   (ít nhất một)
#   chinh-sach-may.ps1 -KiemMisa -ThuMucMisa D:\MISA [-ChanMisa]
#   chinh-sach-may.ps1                      (chỉ xem hiện trạng)
#
# -NguonDien: không ngủ, không ngủ đông khi cắm điện; nút nguồn không làm gì (tránh bấm nhầm tắt máy).
# -CapNhat: Windows Update không tự khởi động lại khi có người đăng nhập.
# -TatMay: chỉ nhóm Administrators được tắt, khởi động lại máy; tắt nút "Shut down" ở màn hình đăng nhập.
#   Lưu chính sách cũ ở %ProgramData%\VivalMayChu\bao-ve\; hoàn tác: -KhoiPhucTatMay. Chưa thử trên Windows 10 Home.
# -TuongLua: IP NAS vào được cổng TEST, DEMO; dải VPN vào được cổng DEV, TEST, DEMO; chặn PostgreSQL từ mạng;
#   gỡ MỌI luật vào cho node.exe mà Windows tự tạo (cả Allow lẫn Block: bấm Cancel ở hộp thoại tường lửa tạo luật Block,
#   chặn luôn NAS); thêm luật theo chương trình node.exe để Windows không hỏi lại.
# -KiemMisa: liệt kê quyền đọc của tài khoản dịch vụ trên thư mục dữ liệu MISA; -ChanMisa thêm quyền Deny đọc.

param(
  [switch]$NguonDien, [switch]$CapNhat, [switch]$TatMay, [switch]$KhoiPhucTatMay,
  [switch]$TuongLua, [string]$NasIp = '', [string]$VpnDaiIp = '',
  [switch]$KiemMisa, [string]$ThuMucMisa = '', [switch]$ChanMisa
)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
$app = Get-App
# Chính sách tắt máy là của cả máy: lưu ngoài thư mục app (không chứa bí mật)
$baoVe = Join-Path $env:ProgramData 'VivalMayChu\bao-ve'
if ($NguonDien -or $CapNhat -or $TatMay -or $KhoiPhucTatMay -or $TuongLua -or $KiemMisa) { Assert-QuanTri }
$test = Get-Ban 'test'; $demo = Get-Ban 'demo'; $dev = Get-Ban 'dev'
$luatNas = "$($app.Ten) - TEST DEMO tu NAS"
$luatVpn = "$($app.Ten) - DEV tu VPN"
$luatPg = "$($app.Ten) - chan PostgreSQL"

if ($NguonDien) {
  & powercfg /change standby-timeout-ac 0
  & powercfg /change hibernate-timeout-ac 0
  & powercfg /hibernate off
  # Nút nguồn: 0 = không làm gì (cắm điện và dùng pin)
  & powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS PBUTTONACTION 0
  & powercfg /setdcvalueindex SCHEME_CURRENT SUB_BUTTONS PBUTTONACTION 0
  & powercfg /setactive SCHEME_CURRENT
  Write-Host 'Đã tắt ngủ, ngủ đông; nút nguồn không tắt máy. Đặt BIOS "Restore on AC power loss" bằng tay.'
}

if ($CapNhat) {
  $k = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU'
  New-Item -Path $k -Force | Out-Null
  New-ItemProperty -Path $k -Name 'NoAutoRebootWithLoggedOnUsers' -Value 1 -PropertyType DWord -Force | Out-Null
  Write-Host 'Đã đặt: không tự khởi động lại sau cập nhật khi có người đăng nhập.'
}

if ($TatMay -or $KhoiPhucTatMay) {
  New-Item -ItemType Directory -Force -Path $baoVe | Out-Null
  $truoc = Join-Path $baoVe 'chinh-sach-truoc.inf'
  $db = Join-Path $baoVe 'secedit.sdb'
  $kSys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
  if ($KhoiPhucTatMay) {
    if (-not (Test-Path $truoc)) { throw "Không thấy $truoc" }
    & secedit /configure /db $db /cfg $truoc /areas USER_RIGHTS /quiet
    if ($LASTEXITCODE -ne 0) { throw "secedit lỗi (mã $LASTEXITCODE)" }
    New-ItemProperty -Path $kSys -Name 'ShutdownWithoutLogon' -Value 1 -PropertyType DWord -Force | Out-Null
    Write-Host 'Đã khôi phục quyền tắt máy như trước.'
  } else {
    if (-not (Test-Path $truoc)) {
      & secedit /export /cfg $truoc /areas USER_RIGHTS /quiet
      if ($LASTEXITCODE -ne 0) { throw "secedit /export lỗi (mã $LASTEXITCODE)" }
    }
    $moi = Join-Path $baoVe 'chinh-sach-moi.inf'
    $noiDung = @('[Unicode]', 'Unicode=yes', '[Version]', 'signature="$CHICAGO$"', 'Revision=1', '[Privilege Rights]', 'SeShutdownPrivilege = *S-1-5-32-544')
    Set-Content -Path $moi -Value $noiDung -Encoding Unicode
    & secedit /configure /db $db /cfg $moi /areas USER_RIGHTS /quiet
    if ($LASTEXITCODE -ne 0) { throw "secedit lỗi (mã $LASTEXITCODE)" }
    # Mặc định Windows 10 cho tắt máy từ màn hình đăng nhập mà không cần đăng nhập: tắt đi
    New-ItemProperty -Path $kSys -Name 'ShutdownWithoutLogon' -Value 0 -PropertyType DWord -Force | Out-Null
    Write-Host 'Đã đặt: chỉ Administrators được tắt/khởi động lại; màn hình đăng nhập không còn nút tắt máy. Đăng xuất, đăng nhập lại A để có hiệu lực.'
  }
}

if ($TuongLua) {
  if (-not $NasIp -and -not $VpnDaiIp) { throw 'Cần ít nhất -NasIp (reverse proxy) hoặc -VpnDaiIp (dải IP VPN, ví dụ 10.8.0.0/24)' }
  if ($NasIp -and $NasIp -notmatch '^\d{1,3}(\.\d{1,3}){3}$') { throw '-NasIp dạng 192.168.1.10' }
  if ($VpnDaiIp -and $VpnDaiIp -notmatch '^\d{1,3}(\.\d{1,3}){3}(/\d{1,2})?$') { throw '-VpnDaiIp dạng 10.8.0.0/24' }
  $node = (Get-Command node -ErrorAction Stop).Source
  Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue | Where-Object { $_.Program -like '*\node.exe' } |
    Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.DisplayName -notlike '* - *' } | ForEach-Object {
      Write-Host "Gỡ luật Windows tự tạo cho node.exe: $($_.DisplayName) ($($_.Action), $($_.Profile))"; Remove-NetFirewallRule -Name $_.Name }
  foreach ($n in @($luatNas, $luatVpn, $luatPg)) { Remove-NetFirewallRule -DisplayName $n -ErrorAction SilentlyContinue }
  if ($NasIp) {
    New-NetFirewallRule -DisplayName $luatNas -Direction Inbound -Protocol TCP -Program $node -LocalPort $test.CongApp, $demo.CongApp `
      -RemoteAddress $NasIp -Action Allow -Profile Any | Out-Null
  }
  if ($VpnDaiIp) {
    # Máy demo, tester vào thẳng qua VPN: cả DEV, TEST, DEMO
    New-NetFirewallRule -DisplayName $luatVpn -Direction Inbound -Protocol TCP -Program $node -LocalPort $dev.CongApp, $test.CongApp, $demo.CongApp `
      -RemoteAddress $VpnDaiIp -Action Allow -Profile Any | Out-Null
  }
  New-NetFirewallRule -DisplayName $luatPg -Direction Inbound -Protocol TCP -LocalPort $dev.CongPg, $test.CongPg, $demo.CongPg `
    -Action Block -Profile Any | Out-Null
  if ($NasIp) { Write-Host "Đã cho $NasIp (NAS) vào cổng $($test.CongApp), $($demo.CongApp)." }
  if ($VpnDaiIp) { Write-Host "Đã cho dải VPN $VpnDaiIp vào cổng $($dev.CongApp), $($test.CongApp), $($demo.CongApp)." }
  Write-Host 'Đã chặn PostgreSQL từ mạng. Luật chỉ có tác dụng khi tường lửa BẬT (xem hiện trạng bên dưới).'
}

if ($KiemMisa) {
  if (-not $ThuMucMisa -or -not (Test-Path -LiteralPath $ThuMucMisa)) { throw 'Cần -ThuMucMisa là thư mục dữ liệu MISA có thật' }
  $svc = $app.TaiKhoanDv
  # Các danh tính mà tài khoản dịch vụ thuộc về khi chạy tác vụ nền
  $sidSvc = (New-Object Security.Principal.NTAccount($svc)).Translate([Security.Principal.SecurityIdentifier]).Value
  $sids = @($sidSvc, 'S-1-1-0', 'S-1-5-11', 'S-1-5-32-545', 'S-1-5-3')
  $doc = [Security.AccessControl.FileSystemRights]'ReadData'
  $hoNguy = @()
  foreach ($d in @(Get-Item -LiteralPath $ThuMucMisa) + @(Get-ChildItem -LiteralPath $ThuMucMisa -Directory -Recurse -Depth 2 -ErrorAction SilentlyContinue)) {
    $acl = Get-Acl -LiteralPath $d.FullName
    foreach ($ace in $acl.Access) {
      try { $sid = $ace.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value } catch { continue }
      if ($sids -contains $sid -and $ace.AccessControlType -eq 'Allow' -and ($ace.FileSystemRights -band $doc)) {
        $hoNguy += "$($d.FullName): $($ace.IdentityReference) $($ace.FileSystemRights)"
      }
    }
  }
  if ($hoNguy.Count) { Write-Host "CÓ thể đọc được bởi $svc qua các quyền sau:"; $hoNguy | Select-Object -First 30 | ForEach-Object { Write-Host "  $_" } }
  else { Write-Host "Không thấy quyền đọc nào dành cho $svc, Users, Authenticated Users, Everyone, BATCH (3 cấp thư mục)." }
  if ($ChanMisa) {
    & icacls $ThuMucMisa /deny "${svc}:(OI)(CI)(RX)" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "icacls /deny lỗi (mã $LASTEXITCODE)" }
    Write-Host "Đã thêm Deny đọc cho $svc trên $ThuMucMisa (gỡ: icacls `"$ThuMucMisa`" /remove:d $svc)."
  }
  Write-Host 'Kiểm thêm bằng tay: SQL Server của MISA không có login BUILTIN\Users hay tài khoản dịch vụ (SSMS > Security > Logins).'
}

# Hiện trạng
$rdp = (Get-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -ErrorAction SilentlyContinue).fDenyTSConnections
$rdpTxt = 'TẮT'; if ($rdp -eq 0) { $rdpTxt = 'BẬT (chỉ dùng qua VPN, không mở cổng 3389 trên router)' }
Write-Host "Remote Desktop: $rdpTxt"
$os = Get-CimInstance Win32_OperatingSystem
Write-Host "Hệ điều hành: $($os.Caption) $($os.Version); RAM: $([math]::Round($os.TotalVisibleMemorySize / 1MB, 1)) GB"
foreach ($p in Get-NetFirewallProfile) {
  $c = ''; if (-not $p.Enabled) { $c = '  <-- TƯỜNG LỬA ĐANG TẮT' } elseif ($p.DefaultInboundAction -eq 'Allow') { $c = '  <-- mặc định CHO PHÉP vào, phải là Block' }
  Write-Host "Tường lửa $($p.Name): bật=$($p.Enabled), mặc định vào=$($p.DefaultInboundAction)$c"
}
foreach ($n in @($luatNas, $luatVpn, $luatPg)) {
  $r = Get-NetFirewallRule -DisplayName $n -ErrorAction SilentlyContinue
  $tt = 'chưa có'; if ($r) { $tt = "có ($($r.Enabled))" }
  Write-Host "Luật tường lửa '$n': $tt"
}
$sw = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name ShutdownWithoutLogon -ErrorAction SilentlyContinue).ShutdownWithoutLogon
Write-Host "Tắt máy từ màn hình đăng nhập: $(if ($sw -eq 0) { 'TẮT' } else { 'BẬT' })"
