---
ma_tai_lieu: GYM-TK-03
ten: Thiết kế cơ sở dữ liệu (ERD và từ điển dữ liệu)
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-03. Thiết kế cơ sở dữ liệu

Nguồn chuẩn: `prisma/schema.prisma` trong repo. Tài liệu này mô tả lại để đưa vào quyển đồ án. Tiền lưu số nguyên (đồng). Enum lưu dạng chuỗi, giá trị hợp lệ kiểm soát ở `src/lib/constants.ts`.

## 1. Sơ đồ quan hệ thực thể

```mermaid
erDiagram
  USER |o--o| EMPLOYEE : "tài khoản của"
  MEMBER ||--o{ SUBSCRIPTION : "đăng ký"
  PACKAGE ||--o{ SUBSCRIPTION : "thuộc gói"
  EMPLOYEE |o--o{ SUBSCRIPTION : "sale bán"
  EMPLOYEE |o--o{ SUBSCRIPTION : "PT phụ trách"
  SUBSCRIPTION ||--o{ PAYMENT : "được thu"
  MEMBER ||--o{ PAYMENT : "nộp"
  EMPLOYEE |o--o{ PAYMENT : "người thu"
  SUBSCRIPTION ||--o{ CHECKIN : "dùng để vào"
  MEMBER ||--o{ CHECKIN : "check-in"
  CLASSTYPE ||--o{ CLASSSESSION : "có buổi"
  EMPLOYEE ||--o{ CLASSSESSION : "dạy"
  CLASSSESSION ||--o{ CLASSBOOKING : "có đặt chỗ"
  MEMBER ||--o{ CLASSBOOKING : "đặt"
  SUBSCRIPTION ||--o{ PTSESSION : "gồm buổi PT"
  MEMBER ||--o{ PTSESSION : "tập"
  EMPLOYEE ||--o{ PTSESSION : "hướng dẫn"
  SUBSCRIPTION ||--o{ PTSCHEDULEREQUEST : "xin khung giờ"
  MEMBER ||--o{ PTSCHEDULEREQUEST : "gửi"
  EMPLOYEE ||--o{ PTSCHEDULEREQUEST : "HLV được đề nghị"
  PTSCHEDULEREQUEST ||--o{ PTSCHEDULETURN : "lượt trao đổi"
  EMPLOYEE ||--o{ COMMISSION : "hưởng"
  PAYMENT |o--o{ COMMISSION : "sinh HH sale"
  PTSESSION |o--o| COMMISSION : "sinh HH PT"
  CLASSBOOKING |o--o| FEEDBACK : "được đánh giá"
  PTSESSION |o--o| FEEDBACK : "được đánh giá"
  MEMBER ||--o{ FEEDBACK : "chấm"
  EMPLOYEE ||--o{ FEEDBACK : "được chấm"
  EMPLOYEE ||--o{ ATTENDANCE : "chấm công"
  PAYROLL ||--o{ PAYROLLITEM : "gồm dòng"
  EMPLOYEE ||--o{ PAYROLLITEM : "được trả"
  SUBSCRIPTION ||--o{ SUBSCRIPTIONFREEZE : "bảo lưu"
  MEMBER ||--o| MEMBERACCOUNT : "tài khoản cổng"
  EMPLOYEE ||--o{ PROSPECT : "phụ trách"
  PACKAGE |o--o{ PROSPECT : "quan tâm"
  PROSPECT ||--o{ PROSPECTCALL : "lần gọi"
  MEMBER |o--o{ PROSPECT : "đã mua"
  SUBSCRIPTION |o--o| PROSPECT : "gói đã mua"
  USER |o--o{ AUDITLOG : "thực hiện"
  SETTING {
    string key
    string value
    datetime effectiveFrom
  }
```

## 2. Từ điển dữ liệu

| Bảng | Mô tả | Thuộc tính chính | Ràng buộc |
|---|---|---|---|
| User | Tài khoản đăng nhập | username, passwordHash, role, isActive, employeeId | username duy nhất; 1 nhân viên tối đa 1 tài khoản |
| Setting | Tham số nghiệp vụ có hiệu lực | key, value, unit, description, effectiveFrom | duy nhất (key, effectiveFrom) |
| Employee | Nhân viên | code, fullName, position, baseSalary, allowance, startDate, status | code duy nhất |
| Attendance | Chấm công ngày | employeeId, workDate, checkIn, checkOut, status, lateMinutes | duy nhất (employeeId, workDate) |
| Member | Hội viên | code, fullName, phone, birthDate, status, joinedAt | code, phone duy nhất |
| MemberAccount | Tài khoản cổng hội viên (BR-28) | memberId, passwordHash, activationHash, activationExpiresAt, isActive, sessionVersion, lastLoginAt | 1 hội viên tối đa 1 tài khoản; chỉ lưu bản băm của mật khẩu và mã kích hoạt |
| Package | Gói tập | code, name, type, durationDays, sessions, price, isActive, gymAccess, classAccess (BR-38) | sessions bắt buộc khi type = PT |
| Subscription | Đăng ký gói | code, memberId, packageId, startDate, endDate, sessionsTotal, sessionsUsed, listPrice, discount, finalAmount, status, saleEmployeeId, trainerId, ptWeekdays, ptStartTime, ptDurationMin (lịch PT cố định, BR-33), gymAccess, classAccess (bản chụp quyền, BR-38), registrationId | finalAmount = listPrice − discount |
| Payment | Phiếu thu | code, subscriptionId, memberId, amount, method, paidAt, receivedById, status, voidReason, voidedAt | tổng amount phiếu VALID ≤ finalAmount; không xóa, chỉ VOID |
| CheckIn | Lượt vào | memberId, subscriptionId, checkInAt, checkOutAt | |
| ClassType | Loại lớp | name, description, color | name duy nhất |
| ClassSession | Buổi lớp | classTypeId, trainerId, room, startAt, endAt, capacity, status | |
| ClassBooking | Đặt chỗ lớp | sessionId, memberId, status | duy nhất (sessionId, memberId) |
| PtSession | Buổi PT | subscriptionId, memberId, trainerId, startAt, durationMin, status, noShowCharged (vắng bị trừ buổi, BR-35) | |
| Feedback | Đánh giá buổi tập (BR-40) | memberId, bookingId, ptSessionId, trainerId, sessionAt, sessionRating, trainerRating, comment | bookingId, ptSessionId duy nhất, đúng một cột có giá trị; điểm từ 1 đến 5 |
| PtScheduleRequest | Yêu cầu lịch tập (BR-34) | subscriptionId, memberId, status, weekdays, startTime, durationMin, trainerId, fromDate, version, openSubscriptionId | openSubscriptionId duy nhất: mỗi gói một yêu cầu đang mở |
| PtScheduleTurn | Lượt trao đổi của yêu cầu | requestId, at, side, actorName, action, proposal, note | chỉ thêm |
| ContactThread | Tin hội viên gửi phòng gym (BR-39) | memberId, kind, waitingSince, memberUnread | waitingSince NULL = không còn tin chờ trả lời |
| ContactMessage | Từng tin trong cuộc trao đổi | threadId, at, side, actorName, body | chỉ thêm |
| OnlineRegistration | Đăng ký hội viên trực tuyến (BR-36) | status, fullName, phone, weekdays, startTime, note, consentAt, consentVersion, passwordHash, openPhone, handledAt, handledBy, rejectReason, memberId | openPhone duy nhất: mỗi số một đăng ký chờ; từ chối thì xóa họ tên, số điện thoại, ghi chú, mật khẩu; duyệt khách mới thì chuyển passwordHash sang MemberAccount, khách cũ thì xóa; một hội viên có nhiều đăng ký |
| OnlineRegistrationPackage | Gói khách chọn trong đăng ký trực tuyến (BR-36) | registrationId, packageId | khóa chính (registrationId, packageId) |
| Prospect | Khách tiềm năng (BR-41) | status, fullName, phone, openPhone, packageId, note, consentAt, ownerId, nextCallAt, lostReason, closedAt, memberId, subscriptionId | openPhone duy nhất: mỗi số một người chăm; không mua thì xóa họ tên, số điện thoại, ghi chú; subscriptionId duy nhất |
| ProspectCall | Lần gọi khách tiềm năng (BR-41) | prospectId, at, actorName, result, nextCallAt, note | chỉ thêm; note bị xóa khi khách không mua |
| Commission | Hoa hồng | employeeId, type, period, baseAmount, rate, amount, paymentId, ptSessionId | ptSessionId duy nhất (1 buổi 1 hoa hồng) |
| Payroll | Bảng lương kỳ | period, standardDays, status, approvedAt | period duy nhất |
| SubscriptionFreeze | Kỳ bảo lưu gói | subscriptionId, fromDate, toDate, days, reason, status, createdById | không chồng kỳ trong cùng đăng ký (kiểm tra ở tầng nghiệp vụ, BR-18) |
| AuditLog | Nhật ký thao tác | at, userId, username, role, action, entity, entityId, summary, detail (JSON), ip | chỉ thêm, không sửa/xóa; chỉ mục (at), (entity, entityId) |
| PayrollItem | Dòng lương | payrollId, employeeId, baseSalary, workDays, salaryByDays, allowance, saleCommission, ptCommission, lateCount, attendanceBonus, netPay | duy nhất (payrollId, employeeId) |

## 3. Giá trị miền (enum)

| Trường | Giá trị |
|---|---|
| User.role | ADMIN, RECEPTIONIST, TRAINER, ACCOUNTANT, SALES |
| Employee.position | MANAGER, RECEPTIONIST, TRAINER, SALES, ACCOUNTANT |
| Package.type | MEMBERSHIP, PT |
| Subscription.status | ACTIVE, FROZEN, EXPIRED, CANCELLED |
| SubscriptionFreeze.status | ACTIVE, ENDED_EARLY, CANCELLED |
| AuditLog.action | LOGIN, LOGIN_FAIL, CREATE, UPDATE, CANCEL, VOID, FREEZE, UNFREEZE, APPROVE, COMPUTE, CHECKIN, CHECKOUT, STATUS, PRINT, ISSUE_CODE, ACTIVATE, LOCK, UNLOCK, BOOK, SCHEDULE, NEGOTIATE, REPLY, FEEDBACK |
| Payment.method | CASH, TRANSFER, CARD |
| Payment.status | VALID, VOID |
| ClassSession.status | SCHEDULED, DONE, CANCELLED |
| ClassBooking.status | BOOKED, ATTENDED, CANCELLED, NO_SHOW |
| PtSession.status | SCHEDULED, DONE, CANCELLED, NO_SHOW |
| PtScheduleRequest.status | PENDING, OFFERED, ACCEPTED, REJECTED, WITHDRAWN, CLOSED |
| PtScheduleTurn.action | PROPOSE, NOTE, ACCEPT, REJECT, WITHDRAW, CLOSE |
| ContactThread.kind | PACKAGE, FREEZE, FEEDBACK, OTHER |
| Prospect.status | OPEN, AGREED, WON, LOST |
| ProspectCall.result | CALL_BACK, NO_ANSWER, AGREED, LOST |
| Attendance.status | PRESENT, LATE, ABSENT, LEAVE |
| Commission.type | SALE, PT |
| Payroll.status | DRAFT, APPROVED |

## 4. Quyết định thiết kế

- **Không lưu cột công nợ:** công nợ luôn tính từ `finalAmount − SUM(Payment.amount)`, tránh lệch số khi sửa/xóa phiếu thu.
- **Lưu snapshot vào PayrollItem và Commission:** lương cơ bản, tỷ lệ hoa hồng tại thời điểm tính được lưu lại, để thay đổi tham số về sau không làm sai lịch sử.
- **Bảng tham số có mốc hiệu lực** thay cho hằng số trong code (GYM-TK-06).
- **Mã nghiệp vụ** (`HV0001`, `DK000001`, `PT000001`, `NV001`) tách khỏi khóa chính `id` để hiển thị và in chứng từ.
