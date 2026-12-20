---
ma_tai_lieu: GYM-TK-08b
ten: Gỡ rối khi kế toán báo "không vào được MISA" (máy chủ LEHONG)
phien_ban: 0.1
ngay: 20/12/2026
---

# GYM-TK-08b. Gỡ rối "anh ơi, em không vào được MISA"

Áp dụng cho máy chủ LEHONG. Mốc hiện trạng ghi lúc 17:54 ngày 20/12/2026: SQL Server `MSSQL$MISASME2023` chạy bằng
LocalSystem, cổng TCP động (lúc ghi là 59691); SQL Browser nghe UDP 1434; VPN SoftEther `SEVPNSERVER` (cổng 443, 992,
1194, 5555) bắc cầu vào LAN, máy kế toán nhận IP 192.168.2.x; tường lửa Windows **tắt**; dữ liệu MISA ở ổ D (còn
khoảng 7 GB trống).

Đường đi: máy kế toán → VPN SoftEther (IP 192.168.2.x) → LEHONG `192.168.2.2` → SQL Server `MISASME2023`
(SQL Browser chỉ cổng) → dữ liệu ổ D. Hỏng ở khâu nào thì MISA báo lỗi ở khâu đó.

## A. Hỏi người báo lỗi (1 phút)

1. Chụp màn hình thông báo lỗi.
2. Mọi người cùng bị hay chỉ một mình? Hỏi thêm một kế toán khác.
3. Biểu tượng VPN SoftEther trên máy họ có đang "Connected" không?

**Cả nhóm cùng bị**: lỗi ở máy chủ, làm mục B. **Chỉ một người**: lỗi ở máy hoặc VPN của người đó, làm mục C.

## B. Kiểm phía máy chủ (một lệnh, chỉ đọc)

Trên LEHONG, tài khoản QM, PowerShell thường (hoặc nhờ Claude chạy qua Remote Control):

```powershell
powershell -ExecutionPolicy Bypass -File F:\Projects\GymApp\scripts\may-chu\kiem-misa.ps1 -Ghi
```

Lệnh in từng mục ĐẠT / CẢNH BÁO / LỖI kèm cách xử lý, lưu bản kết quả ở `C:\ProgramData\VivalMayChu\kiem-misa\`.
Các mục kiểm: máy có vừa khởi động lại hay tắt đột ngột; IP LAN, router, internet; dịch vụ VPN và cổng; SQL Server, cổng
hiện tại, kết nối thử vào cổng qua IP LAN, máy kế toán đang kết nối; SQL Browser; khóa bản quyền; lỗi trong nhật ký SQL
24 giờ; tường lửa; CPU, RAM, chỗ trống ổ C, D; chương trình lạ chiếm cổng VPN/SQL.

Xử lý theo kết quả (lệnh sửa cần PowerShell "Run as administrator", tài khoản QuanTri):

| Kết quả | Nguyên nhân | Xử lý |
| --- | --- | --- |
| SQL Server MISA: LỖI | Dịch vụ dừng | `Start-Service 'MSSQL$MISASME2023'`; nếu lên rồi tắt, đọc dòng "Nhật ký SQL" |
| SQL Browser: LỖI | Máy kế toán không tìm được cổng động | `Start-Service SQLBrowser` |
| VPN: LỖI | Dịch vụ VPN dừng, người ở ngoài không vào được | `Start-Service SEVPNSERVER` |
| Tường lửa: CẢNH BÁO (đang bật) | Ai đó vừa bật tường lửa khi chưa có luật cho MISA | `Set-NetFirewallProfile -All -Enabled False` rồi báo luồng triển khai |
| Ổ D: LỖI/CẢNH BÁO | Ổ đầy, SQL không ghi được | Chuyển bản sao lưu MISA cũ sang ổ E (còn 495 GB) |
| IP LAN / Router: LỖI | Máy chủ rớt mạng hoặc đổi IP | Kiểm cáp, đặt trước IP 192.168.2.2 cho LEHONG trên router |
| Tắt/khởi động lại: CẢNH BÁO | Mất điện, Windows Update | Chờ 5 phút cho dịch vụ lên rồi chạy lại lệnh kiểm |
| Mọi mục ĐẠT mà cả nhóm vẫn không vào | SQL Server treo | `Restart-Service 'MSSQL$MISASME2023' -Force`. **Ngắt mọi người đang dùng MISA**: báo lưu công việc trước |

## C. Chỉ một người bị: kiểm trên máy người đó

1. VPN SoftEther Client "Connected"? Nếu không, kết nối lại; báo sai mật khẩu, hết hạn thì kiểm tài khoản trong
   SoftEther Server Manager.
2. `ipconfig`: card VPN phải có IP **192.168.2.x**. Nếu là 169.254.x.x: VPN nối nhưng chưa nhận IP, ngắt và nối lại,
   hoặc kiểm DHCP của router 192.168.2.1.
3. `Test-NetConnection 192.168.2.2 -Port <cổng SQL>` (cổng lấy ở dòng "SQL Server MISA" của lệnh kiểm mục B).
   True: đường mạng tốt, lỗi ở cấu hình hoặc tài khoản MISA. False: kiểm lại VPN, mạng của người đó (một số mạng
   công cộng chặn cổng VPN).
4. Màn hình đăng nhập MISA: tên máy chủ nên là `192.168.2.2\MISASME2023` (qua VPN thường không tìm được tên LEHONG).
   Báo sai tên đăng nhập, mật khẩu MISA là lỗi tài khoản trong MISA, không phải lỗi mạng.
5. Khởi động lại máy của người đó.

## D. Vẫn không được

Gửi vào luồng triển khai: ảnh lỗi, kết quả lệnh kiểm mục B, kết quả `Test-NetConnection` trên máy người bị lỗi.

## Phòng ngừa

- Giải phóng ổ D (lệnh kiểm cảnh báo khi dưới 10 GB).
- Cố định cổng TCP của SQL Server trong SQL Server Configuration Manager trước khi bật tường lửa (cần duyệt, làm ngoài giờ).
- Mọi thay đổi trên LEHONG (tường lửa, GymApp, cập nhật Windows) làm ngoài giờ kế toán, chạy lệnh kiểm mục B trước và
  ngay sau thay đổi, so với bản đã lưu.
