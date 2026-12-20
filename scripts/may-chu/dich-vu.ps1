# Tài khoản dịch vụ, thư mục gốc và các tác vụ chạy thường trực của GymApp (docs/trien-khai/may-chu-win10.md bước 4, 8, 9).
# Chạy PowerShell "Run as administrator" (tài khoản QuanTri). Tác vụ chạy khi máy khởi động, KHÔNG cần ai đăng nhập.
#
#   dich-vu.ps1 -ChuanBi -TaiKhoanB B      tạo svcvival (nếu chưa có), tạo C:\GymApp với quyền riêng
#   dich-vu.ps1 -Ban test -Install          đăng ký và chạy tác vụ "GymApp - Ban TEST" dưới svcvival
#   dich-vu.ps1 -SaoLuu -Install -Nas \\192.168.1.10\VivalBackup\gymapp   sao lưu DB ba bản hằng ngày (tài khoản B), chép ra NAS
#   dich-vu.ps1                             xem trạng thái
# Gỡ: -Remove thay -Install. Tạm tắt một bản: -Ban demo -Disable; bật lại: -Enable.
#
# Quyền thư mục C:\GymApp (sửa lỗi S-05 của script Suite): bỏ kế thừa từ C:\ (mặc định Authenticated Users được SỬA mọi
# thư mục con tạo mới ở gốc ổ C, nên tài khoản A đọc được .env, dữ liệu PostgreSQL). Chỉ còn: Administrators, SYSTEM toàn
# quyền; B sửa; svcvival sửa trong thư mục bản (test, demo), không vào được pgdata, sao lưu.

param(
  [ValidateSet('test', 'demo')][string]$Ban = '',
  [switch]$ChuanBi, [string]$TaiKhoanB = '',
  [switch]$SaoLuu, [string]$Nas = '',
  [switch]$Install, [switch]$Remove, [switch]$Disable, [switch]$Enable,
  [string]$At = '12:30'
)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'chung.psm1') -Force
$app = Get-App
$svc = $app.TaiKhoanDv
$binDir = Join-Path $app.Goc 'bin'

if ($ChuanBi -or $Install -or $Remove -or $Disable -or $Enable) { Assert-QuanTri }

function Set-Acl-Goc([string]$b) {
  New-Item -ItemType Directory -Force -Path $app.Goc | Out-Null
  & icacls $app.Goc /inheritance:r /grant:r "$($script:SidAdmins):(OI)(CI)F" "$($script:SidSystem):(OI)(CI)F" "${b}:(OI)(CI)M" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "icacls $($app.Goc) lỗi (mã $LASTEXITCODE). Tên tài khoản B '$b' có đúng không?" }
  # svcvival chỉ cần đọc, chạy C:\GymApp\bin (script chay-ban) và đi qua thư mục gốc
  New-Item -ItemType Directory -Force -Path $binDir | Out-Null
  & icacls $app.Goc /grant "${svc}:(RX)" | Out-Null
  & icacls $binDir /grant "${svc}:(OI)(CI)RX" | Out-Null
}

if ($ChuanBi) {
  if (-not $TaiKhoanB) { throw 'Cần -TaiKhoanB (tên đăng nhập Windows của tài khoản phát triển B)' }
  if (-not (Get-LocalUser -Name $TaiKhoanB -ErrorAction SilentlyContinue)) { throw "Không có tài khoản Windows '$TaiKhoanB'" }
  if (Get-LocalUser -Name $svc -ErrorAction SilentlyContinue) { Write-Host "Tài khoản $svc đã có (dùng chung cho các app)." }
  else {
    $pw = Read-Host "Đặt mật khẩu cho tài khoản dịch vụ $svc (dài, ngẫu nhiên, lưu vào trình quản lý mật khẩu)" -AsSecureString
    # Description tối đa 48 ký tự
    New-LocalUser -Name $svc -Password $pw -FullName 'Vival service' -Description 'Chạy bản TEST, DEMO các app Vival' -PasswordNeverExpires -UserMayNotChangePassword | Out-Null
    Write-Host "Đã tạo $svc (không quản trị)."
  }
  # Thêm vào nhóm Users theo SID (tên nhóm khác nhau giữa các bản Windows); đã là thành viên thì bỏ qua
  $users = Get-LocalGroup -SID 'S-1-5-32-545'
  if (-not (Get-LocalGroupMember -Group $users -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "*\$svc" })) {
    Add-LocalGroupMember -Group $users -Member $svc
  }
  Set-Acl-Goc $TaiKhoanB
  Write-Host "Đã tạo $($app.Goc): chỉ Administrators, SYSTEM, $TaiKhoanB (sửa), $svc (chỉ đọc gốc và bin)."
  exit 0
}

if ($Ban) {
  $b = Get-Ban $Ban
  $tn = Get-TenTask $Ban
  if ($Install) {
    if (-not (Get-LocalUser -Name $svc -ErrorAction SilentlyContinue)) { throw "Chưa có tài khoản $svc; chạy -ChuanBi trước." }
    if (-not (Test-Path (Join-Path $b.ThuMuc '.env'))) { throw "Bản $Ban chưa dựng ($($b.ThuMuc)\.env); chạy dung-ban.ps1 trước." }
    if (-not (Test-Path (Join-Path $b.ThuMuc '.next\BUILD_ID'))) { throw "Bản $Ban chưa build ($($b.ThuMuc)\.next)." }
    New-Item -ItemType Directory -Force -Path $binDir | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'chay-ban.ps1'), (Join-Path $PSScriptRoot 'chung.psm1') $binDir -Force
    & icacls $b.ThuMuc /grant "${svc}:(OI)(CI)M" /T /Q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Không cấp được quyền $($b.ThuMuc) cho $svc" }
    $cred = Get-Credential -UserName "$env:COMPUTERNAME\$svc" -Message "Mật khẩu tài khoản $svc"
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$binDir\chay-ban.ps1`" -Ban $Ban" -WorkingDirectory $b.ThuMuc
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
      -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName $tn -Action $action -Trigger $trigger -Settings $settings -User $cred.UserName `
      -Password $cred.GetNetworkCredential().Password -RunLevel Limited -Description "Bản $Ban của $($app.Ten), cổng $($b.CongApp)" -Force | Out-Null
    Start-ScheduledTask -TaskName $tn
    Write-Host "Đã đăng ký '$tn' (tài khoản $svc). Chờ app lên ở cổng $($b.CongApp)..."
    try { Start-Ban $Ban 120; Test-TrangKiem $Ban; Write-Host "App bản $Ban đã lên." }
    catch {
      $i = Get-ScheduledTaskInfo -TaskName $tn
      Write-Host "CHƯA LÊN: $($_.Exception.Message). Mã tác vụ lần chạy trước: $($i.LastTaskResult)."
      Write-Host "  Mã 0x80070569 (1385): $svc thiếu quyền 'Log on as a batch job'; mã 0x8007052E: sai mật khẩu."
      Write-Host "  Xem nhật ký: $($b.ThuMuc)\logs"
      exit 1
    }
  } elseif ($Remove -or $Disable) {
    # Dừng node TRƯỚC qua tệp cờ: dừng tác vụ chỉ giết powershell, node con vẫn chạy (lỗi S-08 của script Suite)
    if (Test-CongMo $b.CongApp) { try { Stop-Ban $Ban 60 } catch { Write-Host "CẢNH BÁO: $($_.Exception.Message)" } }
    Stop-ScheduledTask -TaskName $tn -ErrorAction SilentlyContinue
    if ($Remove) { Unregister-ScheduledTask -TaskName $tn -Confirm:$false -ErrorAction SilentlyContinue; Write-Host "Đã gỡ '$tn'." }
    else { Disable-ScheduledTask -TaskName $tn | Out-Null; Write-Host "Đã tắt '$tn'." }
  } elseif ($Enable) {
    Remove-Item -LiteralPath (Get-TepCo $Ban) -ErrorAction SilentlyContinue
    Enable-ScheduledTask -TaskName $tn | Out-Null; Start-ScheduledTask -TaskName $tn; Write-Host "Đã bật '$tn'."
  }
}

if ($SaoLuu) {
  $ts = Get-TenTaskSaoLuu
  if ($Install) {
    if ($At -notmatch '^\d{1,2}:\d{2}$') { throw 'Giờ chạy dạng HH:mm' }
    if ($Nas -notmatch '^\\\\[^\\]+\\.+') { throw 'Cần -Nas dạng \\192.168.1.10\VivalBackup\gymapp' }
    $dev = (Get-Ban 'dev').ThuMuc
    $cred = Get-Credential -Message 'Tài khoản Windows B (đọc được .env của cả ba bản) và mật khẩu'
    New-Item -ItemType Directory -Force -Path $binDir | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'sao-luu.ps1'), (Join-Path $PSScriptRoot 'chung.psm1') $binDir -Force
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$binDir\sao-luu.ps1`" -Nas `"$Nas`"" -WorkingDirectory $dev
    $trigger = New-ScheduledTaskTrigger -Daily -At $At
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
    Register-ScheduledTask -TaskName $ts -Action $action -Trigger $trigger -Settings $settings -User $cred.UserName `
      -Password $cred.GetNetworkCredential().Password -RunLevel Limited -Description "Sao lưu DB $($app.Ten) ra NAS" -Force | Out-Null
    Write-Host "Đã đăng ký '$ts' lúc $At hằng ngày."
  } elseif ($Remove) { Unregister-ScheduledTask -TaskName $ts -Confirm:$false -ErrorAction SilentlyContinue; Write-Host "Đã gỡ '$ts'." }
}

# Trạng thái
foreach ($n in @((Get-TenTask 'test'), (Get-TenTask 'demo'), (Get-TenTaskSaoLuu))) {
  $t = Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue
  if ($t) {
    $i = Get-ScheduledTaskInfo -TaskName $n
    Write-Host "$n -> $($t.State); tài khoản $($t.Principal.UserId); lần chạy trước $($i.LastRunTime) (mã $($i.LastTaskResult))"
  } else { Write-Host "$n -> chưa đăng ký." }
}
foreach ($k in @('dev', 'test', 'demo')) {
  $b = Get-Ban $k
  $tt = 'tắt'; if (Test-CongMo $b.CongApp) { $tt = 'đang chạy' }
  $pg = 'tắt'; if (Test-CongMo $b.CongPg) { $pg = 'đang chạy' }
  Write-Host "Bản ${k}: app cổng $($b.CongApp) $tt; PostgreSQL cổng $($b.CongPg) $pg"
}
