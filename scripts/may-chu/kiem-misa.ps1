# Kiểm nhanh tình trạng phục vụ MISA SME trên máy chủ (docs/trien-khai/go-roi-misa.md, GYM-TK-08b).
# CHỈ ĐỌC: không khởi động, dừng hay sửa gì. Chạy được bằng tài khoản thường (QM), PowerShell thường:
#   powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\kiem-misa.ps1
#   powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\kiem-misa.ps1 -Ghi    (lưu kết quả để so sánh)
# Kết quả: mỗi dòng ĐẠT / CẢNH BÁO / LỖI kèm gợi ý xử lý; mã thoát 0 = không có LỖI, 1 = có LỖI.
# Tham số máy LEHONG ở bảng $may dưới đây (ghi nhận 20/12/2026); đổi máy thì sửa bảng, không sửa phần kiểm.

param([switch]$Ghi, [int]$SoGioNhatKy = 24)
$ErrorActionPreference = 'Continue'

$may = @{
  IpLan       = '192.168.2.2'        # IP LAN của máy chủ; máy kế toán (qua VPN bắc cầu) kết nối vào IP này
  DaiLan      = '192.168.2.'         # dải IP của máy kế toán (LAN và VPN dùng chung)
  Gateway     = '192.168.2.1'
  DvSql       = 'MSSQL$MISASME2023'  # dịch vụ SQL Server của MISA
  DvBrowser   = 'SQLBrowser'         # cho máy khách tìm cổng động của SQL Server (UDP 1434)
  DvVpn       = 'SEVPNSERVER'        # SoftEther VPN Server
  CongVpn     = @(443, 5555, 1194, 992)
  DvBanQuyen  = 'hasplms'            # khóa bản quyền (cổng 1947), nếu có
  OMisa       = @('C', 'D')          # ổ chứa SQL Server, dữ liệu MISA
  OTrongToiThieuGB = 10             # dưới mức này cảnh báo; dưới 1 GB là lỗi
}

$kq = New-Object System.Collections.ArrayList
function Ghi-Kq([string]$muc, [string]$tt, [string]$chiTiet, [string]$goiY = '') {
  [void]$kq.Add([pscustomobject]@{ Muc = $muc; TrangThai = $tt; ChiTiet = $chiTiet; GoiY = $goiY })
}
# Đọc nhật ký sự kiện; phân biệt 'không có sự kiện' với 'không đọc được' (thiếu quyền...).
function Get-SuKien([hashtable]$loc) {
  try { return @{ Ok = $true; Ds = @(Get-WinEvent -FilterHashtable $loc -ErrorAction Stop) } }
  catch {
    if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { return @{ Ok = $true; Ds = @() } }
    return @{ Ok = $false; Ds = @(); Loi = $_.Exception.Message }
  }
}
function Get-DichVu([string]$ten) { return Get-CimInstance Win32_Service -Filter "Name='$ten'" -ErrorAction SilentlyContinue }

# 1. Máy: thời gian chạy, khởi động lại gần đây
$os = Get-CimInstance Win32_OperatingSystem
$len = (Get-Date) - $os.LastBootUpTime
$tt = 'ĐẠT'; $gy = ''
if ($len.TotalMinutes -lt 30) { $tt = 'CẢNH BÁO'; $gy = 'Máy vừa khởi động lại; SQL Server, VPN có thể chưa lên hết, chờ 5 phút rồi kiểm lại.' }
Ghi-Kq 'Máy chủ' $tt ("Khởi động lúc {0:dd/MM/yyyy HH:mm}, đã chạy {1} ngày {2} giờ" -f $os.LastBootUpTime, $len.Days, $len.Hours) $gy
$tu = (Get-Date).AddHours(-$SoGioNhatKy)
$r = Get-SuKien @{ LogName = 'System'; Id = 41, 6008, 1074; StartTime = $tu }
$tat = $r.Ds
if (-not $r.Ok) { Ghi-Kq 'Tắt/khởi động lại' 'CẢNH BÁO' "Không đọc được nhật ký System: $($r.Loi)" 'Chạy lại bằng QuanTri để xem.' }
elseif ($tat.Count) {
  $m = ($tat | Select-Object -First 3 | ForEach-Object { "{0:dd/MM HH:mm} mã {1}" -f $_.TimeCreated, $_.Id }) -join '; '
  Ghi-Kq 'Tắt/khởi động lại' 'CẢNH BÁO' "$($tat.Count) sự kiện trong $SoGioNhatKy giờ: $m" 'Mã 41/6008: tắt đột ngột (mất điện, treo). Mã 1074: có người hoặc Windows Update khởi động lại.'
} else { Ghi-Kq 'Tắt/khởi động lại' 'ĐẠT' "Không có trong $SoGioNhatKy giờ" }

# 2. Mạng
$ip = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -eq $may.IpLan })
if ($ip.Count) { Ghi-Kq 'IP LAN' 'ĐẠT' "$($may.IpLan) trên $($ip[0].InterfaceAlias)" }
else { Ghi-Kq 'IP LAN' 'LỖI' "Máy không còn IP $($may.IpLan)" 'Card mạng đổi IP (DHCP) hoặc rớt mạng: kiểm cáp, đặt IP tĩnh/đặt trước DHCP trên router cho LEHONG.' }
if (Test-Connection -ComputerName $may.Gateway -Count 2 -Quiet -ErrorAction SilentlyContinue) { Ghi-Kq 'Router' 'ĐẠT' "$($may.Gateway) phản hồi" }
else { Ghi-Kq 'Router' 'LỖI' "$($may.Gateway) không phản hồi" 'Máy chủ mất kết nối LAN: kiểm cáp mạng, switch, router.' }
$net = $false
try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('1.1.1.1', 443); $net = $c.Connected; $c.Close() } catch { }
if ($net) { Ghi-Kq 'Internet' 'ĐẠT' 'Ra được internet' } else { Ghi-Kq 'Internet' 'LỖI' 'Không ra được internet' 'Kế toán ở ngoài sẽ không vào được VPN: kiểm đường truyền, modem.' }

# 3. VPN
$dv = Get-DichVu $may.DvVpn
if ($dv -and $dv.State -eq 'Running') {
  $pidVpn = $dv.ProcessId
  $nghe = @(Get-NetTCPConnection -State Listen -OwningProcess $pidVpn -ErrorAction SilentlyContinue | Select-Object -ExpandProperty LocalPort -Unique)
  $thieu = @($may.CongVpn | Where-Object { $nghe -notcontains $_ })
  $phien = @(Get-NetTCPConnection -State Established -OwningProcess $pidVpn -ErrorAction SilentlyContinue | Where-Object { $_.RemoteAddress -notmatch '^(127\.|::1|192\.168\.)' })
  if ($thieu.Count) { Ghi-Kq 'VPN' 'CẢNH BÁO' "Dịch vụ chạy nhưng không nghe cổng $($thieu -join ', ')" 'Có chương trình khác chiếm cổng (ví dụ 443) hoặc cấu hình VPN đổi.' }
  else { Ghi-Kq 'VPN' 'ĐẠT' "Dịch vụ chạy, nghe $($may.CongVpn -join '/'); $($phien.Count) kết nối từ ngoài" }
} else {
  $s = 'không có'; if ($dv) { $s = $dv.State }
  Ghi-Kq 'VPN' 'LỖI' "Dịch vụ $($may.DvVpn): $s" "Kế toán ở ngoài không vào được. QuanTri: Start-Service $($may.DvVpn)"
}

# 4. SQL Server của MISA
$dv = Get-DichVu $may.DvSql
$congSql = @()
if ($dv -and $dv.State -eq 'Running') {
  $congSql = @(Get-NetTCPConnection -State Listen -OwningProcess $dv.ProcessId -ErrorAction SilentlyContinue | Where-Object { $_.LocalAddress -ne '127.0.0.1' -and $_.LocalAddress -ne '::1' } | Select-Object -ExpandProperty LocalPort -Unique)
  Ghi-Kq 'SQL Server MISA' 'ĐẠT' "$($may.DvSql) đang chạy, cổng TCP $($congSql -join ', ')" 'Cổng là cổng động, có thể đổi sau khi SQL Server khởi động lại.'
  foreach ($p in $congSql) {
    $ok = $false
    try { $c = New-Object Net.Sockets.TcpClient; $c.Connect($may.IpLan, $p); $ok = $c.Connected; $c.Close() } catch { }
    if ($ok) { Ghi-Kq "Mở cổng SQL $p" 'ĐẠT' "Kết nối được $($may.IpLan):$p" }
    else { Ghi-Kq "Mở cổng SQL $p" 'LỖI' "Không kết nối được $($may.IpLan):$p" 'Tường lửa hoặc SQL Server không nghe trên IP LAN.' }
  }
  $kn = @(Get-NetTCPConnection -State Established -OwningProcess $dv.ProcessId -ErrorAction SilentlyContinue | Where-Object { $_.RemoteAddress -like "$($may.DaiLan)*" })
  $may2 = @($kn | Group-Object RemoteAddress | ForEach-Object { "$($_.Name) ($($_.Count))" })
  if ($kn.Count) { Ghi-Kq 'Máy kế toán đang kết nối' 'ĐẠT' ($may2 -join ', ') }
  else { Ghi-Kq 'Máy kế toán đang kết nối' 'CẢNH BÁO' 'Không có máy nào đang kết nối SQL Server' 'Bình thường ngoài giờ làm; trong giờ làm thì nghi VPN, tường lửa hoặc mạng.' }
} else {
  $s = 'không có'; if ($dv) { $s = $dv.State }
  Ghi-Kq 'SQL Server MISA' 'LỖI' "Dịch vụ $($may.DvSql): $s" "Mọi người đều không vào được MISA. QuanTri: Start-Service '$($may.DvSql)'; nếu không lên, xem mục Nhật ký SQL bên dưới."
}
$dv = Get-DichVu $may.DvBrowser
$udp = @(Get-NetUDPEndpoint -LocalPort 1434 -ErrorAction SilentlyContinue)
if ($dv -and $dv.State -eq 'Running' -and $udp.Count) { Ghi-Kq 'SQL Browser' 'ĐẠT' 'Đang chạy, nghe UDP 1434' }
else {
  $s = 'không có'; if ($dv) { $s = $dv.State }
  Ghi-Kq 'SQL Browser' 'LỖI' "Dịch vụ $($may.DvBrowser): $s" "Máy kế toán không tìm được cổng động của SQL Server. QuanTri: Start-Service $($may.DvBrowser)"
}
$dv = Get-DichVu $may.DvBanQuyen
if ($dv) {
  if ($dv.State -eq 'Running') { Ghi-Kq 'Khóa bản quyền' 'ĐẠT' "$($may.DvBanQuyen) đang chạy" }
  else { Ghi-Kq 'Khóa bản quyền' 'LỖI' "$($may.DvBanQuyen): $($dv.State)" "Có thể báo lỗi bản quyền. QuanTri: Start-Service $($may.DvBanQuyen)" }
}
$r = Get-SuKien @{ LogName = 'Application'; ProviderName = $may.DvSql; Level = 1, 2; StartTime = $tu }
$loiSql = $r.Ds
if (-not $r.Ok) { Ghi-Kq 'Nhật ký SQL' 'CẢNH BÁO' "Không đọc được nhật ký Application: $($r.Loi)" 'Chạy lại bằng QuanTri để xem.' }
elseif ($loiSql.Count) {
  $m = ($loiSql | Select-Object -First 3 | ForEach-Object { "{0:dd/MM HH:mm} {1}" -f $_.TimeCreated, (($_.Message -split "`n")[0]).Trim() }) -join ' | '
  Ghi-Kq 'Nhật ký SQL' 'CẢNH BÁO' "$($loiSql.Count) lỗi trong $SoGioNhatKy giờ: $m" 'Đọc thông báo: ổ đầy, tệp log đầy, CSDL nghi hỏng (suspect) cần xử lý theo hướng dẫn MISA.'
} else { Ghi-Kq 'Nhật ký SQL' 'ĐẠT' "Không có lỗi trong $SoGioNhatKy giờ" }

# 5. Tường lửa (mốc 20/12/2026: tắt cả 3 chế độ)
$bat = @(Get-NetFirewallProfile -ErrorAction SilentlyContinue | Where-Object { $_.Enabled })
if ($bat.Count) { Ghi-Kq 'Tường lửa' 'CẢNH BÁO' "Đang BẬT: $(($bat | ForEach-Object { $_.Name }) -join ', ') (mốc 20/12/2026 là tắt)" 'Nếu vừa bật mà kế toán mất kết nối: QuanTri chạy Set-NetFirewallProfile -All -Enabled False để quay lại, rồi báo luồng triển khai.' }
else { Ghi-Kq 'Tường lửa' 'ĐẠT' 'Tắt cả 3 chế độ (như mốc 20/12/2026)' }

# 6. Tài nguyên
$cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
$ramTrong = [math]::Round($os.FreePhysicalMemory / 1MB, 1)
$tt = 'ĐẠT'; $gy = ''
if ($cpu -ge 90 -or $ramTrong -lt 2) { $tt = 'CẢNH BÁO'; $gy = 'Máy quá tải làm MISA chậm, treo: xem các tiến trình nặng bên dưới.' }
Ghi-Kq 'CPU, RAM' $tt "CPU $cpu%; RAM trống $ramTrong GB" $gy
foreach ($o in $may.OMisa) {
  $d = Get-PSDrive -Name $o -PSProvider FileSystem -ErrorAction SilentlyContinue
  if (-not $d) { continue }
  $gb = [math]::Round($d.Free / 1GB, 1)
  if ($gb -lt 1) { Ghi-Kq "Ổ $o" 'LỖI' "Còn $gb GB" 'Ổ gần hết chỗ: SQL Server ngừng ghi, MISA báo lỗi. Dọn tệp sao lưu cũ, chuyển sang ổ khác.' }
  elseif ($gb -lt $may.OTrongToiThieuGB) { Ghi-Kq "Ổ $o" 'CẢNH BÁO' "Còn $gb GB" "Dưới $($may.OTrongToiThieuGB) GB: lên kế hoạch dọn ổ." }
  else { Ghi-Kq "Ổ $o" 'ĐẠT' "Còn $gb GB" }
}
$nang = Get-Process -ErrorAction SilentlyContinue | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 |
  ForEach-Object { "{0} {1:N0} MB" -f $_.ProcessName, ($_.WorkingSet64 / 1MB) }
Ghi-Kq 'Tiến trình nặng (RAM)' 'THÔNG TIN' ($nang -join '; ')

# 7. GymApp và các app khác trên máy: có chiếm cổng của MISA/VPN không
$congKhac = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { ($may.CongVpn + $congSql) -contains $_.LocalPort })
$chiem = @($congKhac | ForEach-Object { $p = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -notmatch 'vpnserver|sqlservr') { "$($p.ProcessName):$($_.LocalPort)" } } | Select-Object -Unique)
if ($chiem.Count) { Ghi-Kq 'Xung đột cổng' 'LỖI' ($chiem -join ', ') 'Chương trình khác đang nghe cổng của VPN/SQL: dừng chương trình đó.' }
else { Ghi-Kq 'Xung đột cổng' 'ĐẠT' 'Không chương trình lạ nào chiếm cổng VPN, SQL' }

# Kết quả
$out = @("Kiểm MISA trên $env:COMPUTERNAME lúc $(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')", '')
foreach ($r in $kq) {
  $out += ("[{0}] {1}: {2}" -f $r.TrangThai, $r.Muc, $r.ChiTiet)
  if ($r.GoiY -and $r.TrangThai -ne 'ĐẠT') { $out += "      -> $($r.GoiY)" }
}
$soLoi = @($kq | Where-Object { $_.TrangThai -eq 'LỖI' }).Count
$soCb = @($kq | Where-Object { $_.TrangThai -eq 'CẢNH BÁO' }).Count
$out += ''
$out += "TỔNG: $soLoi LỖI, $soCb CẢNH BÁO. Phía máy chủ $(if ($soLoi) { 'CÓ VẤN ĐỀ' } else { 'ổn; nếu kế toán vẫn không vào được, kiểm phía máy kế toán (GYM-TK-08b mục B)' })."
$out | ForEach-Object { Write-Host $_ }
if ($Ghi) {
  $dir = Join-Path $env:ProgramData 'VivalMayChu\kiem-misa'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $f = Join-Path $dir ("kiem-misa-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.txt')
  [IO.File]::WriteAllLines($f, [string[]]$out, (New-Object Text.UTF8Encoding($true)))
  Write-Host "Đã lưu: $f"
}
if ($soLoi) { exit 1 } else { exit 0 }
