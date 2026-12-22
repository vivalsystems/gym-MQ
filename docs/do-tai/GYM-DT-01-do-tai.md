---
ma_tai_lieu: GYM-DT-01
ten: Đo tải và thời gian phản hồi
phien_ban: 1.0
ngay: 23/12/2026
---

# GYM-DT-01. Đo tải và thời gian phản hồi

## 1. Kết luận

- **Quy mô một phòng gym thật (1.090 hội viên, 61.388 lượt check-in), PostgreSQL:** 20 người dùng cùng lúc, mỗi người nghỉ 2–5 giây giữa hai thao tác, thì 95% yêu cầu xong trong 106 ms. Ép tải liên tục, hệ thống giữ p95 dưới 1 giây tới 10 luồng, khoảng 37 yêu cầu/giây.
- **Dữ liệu tăng lên 5.090 hội viên:** 20 người dùng bình thường vẫn có p95 411 ms; ép tải liên tục chỉ giữ được p95 dưới 1 giây ở 5 luồng.
- **Dữ liệu vẫn đúng dưới tải:** cả sáu cấu hình không có yêu cầu lỗi; số check-in và phiếu thu trong CSDL khớp số lần gửi thành công; không có thu vượt công nợ, check-in trùng hay lớp quá sức chứa (BR-04, BR-08, BR-10, BR-23).
- **Điểm nghẽn là CPU của tiến trình Node.js, không phải CSDL:** ở mọi bậc, ứng dụng dùng hết một lõi trong khi cả máy mới dùng 28–47%. Vì vậy tăng số luồng chỉ làm hàng đợi dài ra, thông lượng không tăng.
- **Phép đo tìm ra lỗi mà kiểm thử chức năng không thấy** vì dữ liệu mẫu chỉ có 90 hội viên (mục 4).

Ngưỡng 1.000 ms là ngưỡng do phép đo chọn, đổi được bằng `--nguong`; đặc tả GYM-TK-01 chưa có yêu cầu phi chức năng về thời gian phản hồi.

## 2. Phương pháp

| Nội dung | Cách làm |
|---|---|
| Yêu cầu gửi đi | HTTP thật tới bản production: GET trang và POST form (Server Action) với trường ẩn lấy từ HTML, qua đủ phân quyền, transaction, khóa dòng, nhật ký. Không tính file tĩnh và thời gian trình duyệt vẽ trang |
| Kiểm tra đúng/sai | Mỗi phản hồi phải chứa nội dung mong đợi; mã 200 mà sai nội dung vẫn tính là lỗi |
| Hỗn hợp thao tác | 23 màn hình đọc và 8 thao tác ghi theo trọng số, nặng về quầy lễ tân: check-in bằng mã và QR, check-out, tìm hội viên, thu tiền. Trọng số do người đo ước lượng, ghi ở `scripts/do-tai/ban-tai.mjs` |
| Một người dùng | Từng màn hình, 20 lần liên tiếp |
| Vận hành bình thường | 20 người dùng, nghỉ 2–5 giây giữa hai thao tác, 30 giây |
| Ép tải | 1, 5, 10, 20, 50 luồng gửi liên tục, 15 giây mỗi bậc sau 3 giây làm nóng; lặp lại bậc 1 ở cuối để biết hệ thống có chậm dần không |
| Dữ liệu | Bộ mẫu 90 hội viên, cộng thêm 1.000 hoặc 5.000 hội viên với 18 tháng lịch sử, sinh cố định bằng `scripts/do-tai/du-lieu.ts` |

p50, p95, p99: thời gian mà 50%, 95%, 99% số yêu cầu xong trong đó.

## 3. Kết quả

Đo lúc 03:03 ngày 23/12/2026 (giờ Việt Nam), mã nguồn tại commit `c39909e`.

### Cấu hình máy đo

| Mục | Giá trị |
|---|---|
| CPU | Intel(R) Xeon(R) Processor @ 2.10GHz, 4 lõi (máy ảo trên đám mây) |
| RAM | 16 GB |
| Hệ điều hành | Linux 6.18.44-fc-v4990 x64 |
| Nền tảng | Node.js v22.24.0, Next.js 16.5.3, bản production, một tiến trình `server.mjs` |
| CSDL | PostgreSQL 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1); SQLite 3.53.2 |
| Vị trí bộ bắn tải | Cùng máy với ứng dụng và CSDL, qua 127.0.0.1 (không gồm độ trễ mạng) |

### Quy mô dữ liệu

| Bộ dữ liệu | Đăng ký | Phiếu thu | Hoa hồng | Check-in | Check-in trong ngày |
|---|---:|---:|---:|---:|---:|
| PostgreSQL, 90 hội viên | 142 | 157 | 422 | 1.620 | 0 |
| PostgreSQL, 1.090 hội viên | 2.095 | 2.110 | 2.375 | 61.388 | 177 |
| PostgreSQL, 5.090 hội viên | 9.525 | 9.540 | 9.805 | 290.928 | 924 |
| SQLite, 90 hội viên | 142 | 157 | 422 | 1.620 | 0 |
| SQLite, 1.090 hội viên | 2.095 | 2.110 | 2.375 | 61.388 | 177 |
| SQLite, 5.090 hội viên | 9.525 | 9.540 | 9.805 | 290.928 | 924 |

### Tổng hợp

Sức chứa là số luồng gửi liên tục cao nhất trong các bậc 1, 5, 10, 20, 50 mà p95 không quá 1.000 ms và không có lỗi.

| Bộ dữ liệu | 20 người dùng bình thường: p50 (ms) | p95 (ms) | Lỗi | Sức chứa (luồng) | Thông lượng tại đó (yêu cầu/giây) | p95 tại đó (ms) |
|---|---:|---:|---:|---:|---:|---:|
| PostgreSQL, 90 hội viên | 24 | 61 | 0 | 20 | 44,6 | 816 |
| PostgreSQL, 1.090 hội viên | 31 | 106 | 0 | 10 | 36,9 | 505 |
| PostgreSQL, 5.090 hội viên | 74 | 411 | 0 | 5 | 14,1 | 811 |
| SQLite, 90 hội viên | 22 | 58 | 0 | 20 | 46,0 | 625 |
| SQLite, 1.090 hội viên | 35 | 116 | 0 | 10 | 28,9 | 564 |
| SQLite, 5.090 hội viên | 107 | 772 | 0 | 1 | 11,8 | 290 |

### Thời gian phản hồi từng màn hình, một người dùng

p50 / p95, đơn vị ms, mỗi màn hình 20 lần.

| Màn hình | PostgreSQL, 90 hội viên | PostgreSQL, 1.090 hội viên | PostgreSQL, 5.090 hội viên | SQLite, 90 hội viên | SQLite, 1.090 hội viên | SQLite, 5.090 hội viên |
|---|---:|---:|---:|---:|---:|---:|
| Tổng quan (quản lý) | 26 / 29 | 77 / 92 | 377 / 441 | 26 / 35 | 93 / 113 | 385 / 452 |
| Tổng quan (HLV) | 14 / 19 | 12 / 16 | 15 / 23 | 14 / 19 | 13 / 17 | 12 / 18 |
| Tổng quan (sale) | 15 / 19 | 26 / 30 | 95 / 115 | 16 / 20 | 27 / 35 | 81 / 102 |
| Check-in | 10 / 14 | 21 / 32 | 47 / 69 | 13 / 17 | 37 / 49 | 104 / 146 |
| Danh sách hội viên | 22 / 27 | 45 / 50 | 189 / 215 | 19 / 23 | 47 / 65 | 173 / 199 |
| Tìm hội viên | 17 / 20 | 16 / 19 | 28 / 30 | 15 / 19 | 15 / 18 | 21 / 25 |
| Chi tiết hội viên | 22 / 27 | 23 / 27 | 30 / 39 | 21 / 29 | 20 / 26 | 24 / 32 |
| Danh sách đăng ký | 62 / 81 | 74 / 95 | 105 / 120 | 58 / 84 | 74 / 96 | 79 / 106 |
| Chi tiết đăng ký | 19 / 24 | 20 / 30 | 28 / 32 | 14 / 21 | 16 / 23 | 23 / 27 |
| Lịch lớp tuần | 14 / 18 | 13 / 18 | 17 / 19 | 13 / 21 | 13 / 18 | 12 / 17 |
| Lịch PT | 26 / 34 | 28 / 33 | 33 / 40 | 25 / 32 | 27 / 34 | 31 / 38 |
| Phiếu thu | 19 / 27 | 17 / 21 | 24 / 28 | 15 / 19 | 18 / 26 | 19 / 27 |
| Công nợ | 23 / 26 | 62 / 76 | 285 / 347 | 18 / 22 | 62 / 83 | 293 / 386 |
| Chấm công | 16 / 22 | 13 / 18 | 21 / 25 | 14 / 18 | 15 / 21 | 18 / 26 |
| Hoa hồng | 39 / 52 | 59 / 79 | 191 / 213 | 36 / 40 | 61 / 78 | 161 / 194 |
| Bảng lương | 13 / 18 | 10 / 13 | 13 / 18 | 10 / 13 | 10 / 17 | 11 / 18 |
| Báo cáo tháng | 16 / 20 | 36 / 45 | 135 / 156 | 15 / 19 | 42 / 54 | 170 / 195 |
| Giữ chân hội viên | 27 / 32 | 78 / 97 | 351 / 442 | 23 / 25 | 96 / 109 | 381 / 450 |
| Doanh thu chưa thực hiện | 23 / 27 | 69 / 82 | 331 / 371 | 20 / 23 | 81 / 98 | 271 / 356 |
| Hội viên: thẻ | 18 / 22 | 19 / 22 | 23 / 25 | 12 / 20 | 13 / 16 | 18 / 24 |
| Hội viên: gói tập | 18 / 26 | 19 / 23 | 26 / 31 | 12 / 15 | 13 / 19 | 21 / 31 |
| Hội viên: lớp nhóm | 18 / 23 | 19 / 26 | 21 / 28 | 15 / 22 | 14 / 22 | 17 / 23 |
| Hội viên: lấy mã QR | 9 / 11 | 9 / 13 | 11 / 15 | 6 / 9 | 6 / 9 | 7 / 11 |
| Ghi: check-in | 34 / 42 | 43 / 50 | 71 / 88 | 25 / 38 | 45 / 52 | 123 / 133 |
| Ghi: check-out | 21 / 28 | 30 / 34 | 53 / 63 | 21 / 26 | 40 / 48 | 112 / 151 |
| Ghi: check-in bằng QR | 34 / 45 | 43 / 51 | 73 / 81 | 25 / 35 | 52 / 59 | 134 / 156 |
| Ghi: lập phiếu thu | 35 / 43 | 39 / 46 | 46 / 57 | 24 / 30 | 25 / 33 | 30 / 38 |
| Ghi: đăng nhập | 102 / 112 | 104 / 121 | 110 / 121 | 94 / 108 | 94 / 107 | 92 / 104 |
| Ghi: hội viên đăng nhập | 107 / 120 | 104 / 121 | 113 / 134 | 98 / 107 | 99 / 119 | 100 / 118 |
| Ghi: hội viên đặt lớp | 38 / 46 | 39 / 49 | 44 / 50 | 25 / 34 | 27 / 38 | 30 / 40 |
| Ghi: hội viên hủy chỗ | 31 / 39 | 33 / 39 | 35 / 41 | 24 / 27 | 24 / 31 | 24 / 32 |

### Ép tải theo bậc

Mỗi luồng gửi yêu cầu kế tiếp ngay khi nhận xong, không nghỉ, 15 giây mỗi bậc. CPU ứng dụng tính theo một lõi (100% = hết một lõi).

**PostgreSQL, 90 hội viên**

| Số luồng | Yêu cầu/giây | p50 (ms) | p95 (ms) | p99 (ms) | p95 đọc (ms) | p95 ghi (ms) | Lỗi | CPU ứng dụng | CPU cả máy | CPU bộ bắn tải | RAM ứng dụng (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 39,9 | 21 | 49 | 99 | 39 | 97 | 0 | 98% | 30% | 4% | 1.182 |
| 5 | 49,9 | 83 | 192 | 402 | 154 | 282 | 0 | 115% | 35% | 6% | 1.246 |
| 10 | 49,4 | 181 | 384 | 582 | 281 | 490 | 0 | 117% | 36% | 6% | 1.489 |
| 20 | 44,6 | 401 | 816 | 1.036 | 595 | 977 | 0 | 116% | 36% | 5% | 1.577 |
| 50 | 41,9 | 1.057 | 2.070 | 2.426 | 1.505 | 2.425 | 0 | 120% | 36% | 5% | 1.594 |
| 1 (đo lại) | 38,2 | 20 | 55 | 102 | 46 | 96 | 0 | 97% | 30% | 5% | 1.618 |

**PostgreSQL, 1.090 hội viên**

| Số luồng | Yêu cầu/giây | p50 (ms) | p95 (ms) | p99 (ms) | p95 đọc (ms) | p95 ghi (ms) | Lỗi | CPU ứng dụng | CPU cả máy | CPU bộ bắn tải | RAM ứng dụng (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 30,1 | 24 | 85 | 103 | 85 | 96 | 0 | 101% | 33% | 3% | 953 |
| 5 | 34,7 | 132 | 286 | 391 | 242 | 342 | 0 | 121% | 40% | 4% | 1.040 |
| 10 | 36,9 | 245 | 505 | 639 | 382 | 639 | 0 | 119% | 39% | 4% | 1.246 |
| 20 | 31,8 | 560 | 1.163 | 1.320 | 847 | 1.305 | 0 | 126% | 40% | 4% | 1.334 |
| 50 | 28,9 | 1.583 | 2.789 | 2.958 | 2.083 | 2.938 | 0 | 123% | 40% | 4% | 1.348 |
| 1 (đo lại) | 28,1 | 26 | 83 | 99 | 82 | 95 | 0 | 101% | 33% | 4% | 1.352 |

**PostgreSQL, 5.090 hội viên**

| Số luồng | Yêu cầu/giây | p50 (ms) | p95 (ms) | p99 (ms) | p95 đọc (ms) | p95 ghi (ms) | Lỗi | CPU ứng dụng | CPU cả máy | CPU bộ bắn tải | RAM ứng dụng (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 14,8 | 32 | 300 | 385 | 347 | 103 | 0 | 103% | 39% | 2% | 1.363 |
| 5 | 14,1 | 278 | 811 | 917 | 741 | 917 | 0 | 125% | 46% | 2% | 1.389 |
| 10 | 14,3 | 653 | 1.319 | 1.505 | 1.207 | 1.505 | 0 | 128% | 46% | 2% | 1.488 |
| 20 | 12,0 | 1.364 | 2.839 | 3.198 | 2.048 | 3.209 | 0 | 132% | 47% | 2% | 1.625 |
| 50 | 8,3 | 4.218 | 7.779 | 8.544 | 5.638 | 8.544 | 0 | 130% | 45% | 2% | 1.750 |
| 1 (đo lại) | 13,2 | 31 | 320 | 442 | 328 | 116 | 0 | 107% | 39% | 2% | 1.748 |

**SQLite, 90 hội viên**

| Số luồng | Yêu cầu/giây | p50 (ms) | p95 (ms) | p99 (ms) | p95 đọc (ms) | p95 ghi (ms) | Lỗi | CPU ứng dụng | CPU cả máy | CPU bộ bắn tải | RAM ứng dụng (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 43,3 | 19 | 46 | 97 | 42 | 94 | 0 | 106% | 28% | 4% | 1.178 |
| 5 | 49,2 | 94 | 180 | 393 | 162 | 214 | 0 | 111% | 29% | 5% | 1.231 |
| 10 | 49,4 | 196 | 305 | 497 | 287 | 335 | 0 | 114% | 30% | 5% | 1.384 |
| 20 | 46,0 | 409 | 625 | 842 | 580 | 707 | 0 | 112% | 29% | 5% | 1.548 |
| 50 | 41,8 | 1.079 | 1.803 | 1.937 | 1.717 | 1.900 | 0 | 115% | 30% | 4% | 1.568 |
| 1 (đo lại) | 45,0 | 17 | 49 | 91 | 35 | 90 | 0 | 106% | 28% | 5% | 2.008 |

**SQLite, 1.090 hội viên**

| Số luồng | Yêu cầu/giây | p50 (ms) | p95 (ms) | p99 (ms) | p95 đọc (ms) | p95 ghi (ms) | Lỗi | CPU ứng dụng | CPU cả máy | CPU bộ bắn tải | RAM ứng dụng (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 30,5 | 22 | 85 | 112 | 84 | 93 | 0 | 109% | 28% | 3% | 916 |
| 5 | 30,0 | 163 | 308 | 406 | 308 | 309 | 0 | 115% | 30% | 3% | 946 |
| 10 | 28,9 | 344 | 564 | 643 | 538 | 600 | 0 | 114% | 30% | 3% | 985 |
| 20 | 26,0 | 722 | 1.071 | 1.175 | 1.056 | 1.123 | 0 | 116% | 30% | 3% | 1.055 |
| 50 | 24,5 | 1.827 | 2.465 | 2.655 | 2.281 | 2.655 | 0 | 119% | 31% | 3% | 1.271 |
| 1 (đo lại) | 25,9 | 25 | 97 | 138 | 98 | 97 | 0 | 111% | 29% | 3% | 1.269 |

**SQLite, 5.090 hội viên**

| Số luồng | Yêu cầu/giây | p50 (ms) | p95 (ms) | p99 (ms) | p95 đọc (ms) | p95 ghi (ms) | Lỗi | CPU ứng dụng | CPU cả máy | CPU bộ bắn tải | RAM ứng dụng (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 11,8 | 30 | 290 | 474 | 333 | 166 | 0 | 113% | 29% | 1% | 1.225 |
| 5 | 9,7 | 466 | 1.005 | 1.298 | 997 | 1.298 | 0 | 118% | 30% | 1% | 1.238 |
| 10 | 10,1 | 932 | 1.504 | 1.615 | 1.504 | 1.542 | 0 | 117% | 30% | 1% | 1.311 |
| 20 | 7,5 | 2.040 | 3.536 | 3.887 | 3.450 | 3.615 | 0 | 119% | 31% | 1% | 1.344 |
| 50 | 5,7 | 4.573 | 7.096 | 7.261 | 6.228 | 7.259 | 0 | 118% | 30% | 1% | 1.372 |
| 1 (đo lại) | 9,4 | 34 | 410 | 459 | 433 | 256 | 0 | 118% | 30% | 2% | 1.395 |

### Đối chiếu dữ liệu sau khi ép tải

| Bộ dữ liệu | Check-in: bộ bắn / CSDL | Phiếu thu: bộ bắn / CSDL | Hội viên có hai lượt mở | Đăng ký thu vượt công nợ | Buổi lớp quá sức chứa |
|---|---:|---:|---:|---:|---:|
| PostgreSQL, 90 hội viên | 438 / 438 | 173 / 173 | 0 | 0 | 0 |
| PostgreSQL, 1.090 hội viên | 347 / 347 | 128 / 128 | 0 | 0 | 0 |
| PostgreSQL, 5.090 hội viên | 186 / 186 | 65 / 65 | 0 | 0 | 0 |
| SQLite, 90 hội viên | 450 / 450 | 182 / 182 | 0 | 0 | 0 |
| SQLite, 1.090 hội viên | 310 / 310 | 116 / 116 | 0 | 0 | 0 |
| SQLite, 5.090 hội viên | 153 / 153 | 56 / 56 | 0 | 0 | 0 |

## 4. Lỗi tìm được nhờ đo tải, đã sửa

| Hiện tượng | Nguyên nhân | Cách sửa | Trước | Sau |
|---|---|---|---|---|
| Tổng quan, Công nợ, Hội viên báo lỗi trên SQLite ở 1.090 hội viên | Truyền từng id vào một câu SQL, vượt giới hạn khoảng 1.000 tham số của SQLite qua Prisma (mã P2029) | Chia lô trong `paidMap`; trang Hội viên lấy đăng ký bằng điều kiện thay vì `include` | Lỗi 500 | 93 / 62 / 47 ms |
| Giữ chân, Báo cáo tháng lỗi cùng loại (test với 1.200 hội viên) | Như trên, do `select`/`include` lồng nhau | Tách truy vấn, ghép trong bộ nhớ | Lỗi | 96 / 42 ms |
| Phiếu thu đọc mọi phiếu trong khoảng lọc rồi mới chia trang | `include` trên toàn bộ kết quả | Đếm, cộng và chia trang bằng CSDL | 34 ms | 24 ms |
| Check-in chậm dần trong ngày; lỗi khi hơn khoảng 1.000 lượt/ngày trên SQLite | Mỗi lần check-in dựng lại danh sách tất cả lượt trong ngày | Chỉ hiện 50 lượt gần nhất, tổng số đếm riêng | Ghi check-in 164 ms | 71 ms |
| Giữ chân mất nhiều giây trên SQLite ở 5.090 hội viên, chặn mọi người dùng khác trong lúc đó | Truy vấn con lọc hội viên trên bảng không có chỉ mục phù hợp. Lỗi này do chính cách sửa trung gian ở dòng hai gây ra, được lượt đo thứ hai phát hiện | Bỏ truy vấn con, lọc trong bộ nhớ | 5.539 ms | 381 ms |

Số ms là p50, một người dùng; dòng một và hai đo trên SQLite, 1.090 hội viên; dòng ba và bốn trên PostgreSQL, 5.090 hội viên; dòng cuối trên SQLite, 5.090 hội viên. Test `tests/unit/quy-mo-lon.test.mts` chạy các báo cáo với 1.200 hội viên để lỗi loại này không quay lại.

## 5. Giới hạn của phép đo

- Đo trên máy ảo đám mây, không phải máy chủ triển khai; không gồm độ trễ mạng. Số tuyệt đối trên máy khác sẽ khác.
- Hai lần đo cùng cấu hình có thể lệch đáng kể: ở PostgreSQL, 5.090 hội viên, 5 luồng, lần trước đạt p95 498 ms, lần này 811 ms, dù mã nguồn chỉ khác báo cáo Giữ chân. Chênh lệch dưới khoảng 60% ở bậc ép tải không nên coi là cải thiện hay suy giảm.
- Bộ bắn tải chạy cùng máy, dùng tối đa 6% một lõi nên ảnh hưởng nhỏ.
- Chatbot tư vấn không nằm trong phép đo vì có giới hạn tần suất.

## 6. Chạy lại

```bash
npm run load:test                                   # SQLite, ba quy mô, khoảng 13 phút
DO_TAI_PG_URL=postgresql://user:pass@localhost:5432/gym_do_tai npm run load:test     # PostgreSQL rồi SQLite, khoảng 27 phút
npm run load:test -- --so-voi docs/do-tai/ket-qua-20261223.json                      # kèm bảng so với lần đo này
npm run load:test -- --quy-mo 1000 --giay 5 --lan 5                                  # chạy nhanh
```

CSDL trong `DO_TAI_PG_URL` bị xóa sạch nên tên phải có `do_tai`. `dev.db` không bị đụng tới. Không chạy trên máy đang phục vụ người dùng. Khi thêm màn hình mới, thêm một dòng vào `TRANG` trong `scripts/do-tai/ban-tai.mjs`. Lệnh trả mã lỗi khác 0 nếu đối chiếu CSDL không khớp.
