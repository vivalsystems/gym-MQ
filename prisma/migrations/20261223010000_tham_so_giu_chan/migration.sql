-- BR-29: tham số báo cáo giữ chân hội viên (docs/adr/ADR-012). Chỉ thêm khi CSDL chưa có key.
-- Hiệu lực từ 01/01/2000 để áp dụng cho mọi CSDL đang chạy; đổi giá trị = thêm bản ghi mới trên trang Tham số.
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'RENEWAL_GRACE_DAYS', '15', 'ngày', 'Số ngày chờ sau khi gói hết hạn, đăng ký lại trong thời gian này vẫn tính là gia hạn', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'RENEWAL_GRACE_DAYS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'RISK_ABSENT_DAYS_MEDIUM', '7', 'ngày', 'Số ngày không đến tập để xếp nguy cơ trung bình', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'RISK_ABSENT_DAYS_MEDIUM');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'RISK_ABSENT_DAYS_HIGH', '14', 'ngày', 'Số ngày không đến tập để xếp nguy cơ cao', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'RISK_ABSENT_DAYS_HIGH');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'RISK_RECENT_DAYS', '14', 'ngày', 'Số ngày gần nhất dùng tính tần suất tập hiện tại', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'RISK_RECENT_DAYS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'RISK_BASELINE_DAYS', '42', 'ngày', 'Số ngày trước đó dùng làm tần suất tập nền của chính hội viên', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'RISK_BASELINE_DAYS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'RISK_DROP_RATE', '0.5', 'tỷ lệ', 'Mức giảm tần suất tập so với tần suất nền để xếp nguy cơ trung bình', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'RISK_DROP_RATE');
