// Trang Tham số: chia nhóm, hiển thị và đọc giá trị nhập (GYM-TK-06).
import assert from "node:assert/strict";
import { test } from "node:test";
import { SETTING_GROUPS, groupSettings, parseSetting, settingInput, settingLabel, showSetting } from "../../src/lib/setting-form";
import { BusinessError } from "../../src/lib/services/errors";
import { SETTING_KEYS, type SettingKey } from "../../src/lib/settings";

test("Mỗi tham số nằm đúng một nhóm; tham số chưa xếp nhóm vào nhóm Khác", () => {
  assert.deepEqual(groupSettings(SETTING_KEYS).flatMap((g) => g.keys).sort(), [...SETTING_KEYS].sort());
  const extra = groupSettings([...SETTING_KEYS, "MOI" as SettingKey]);
  assert.deepEqual(extra.at(-1), { id: "khac", title: "Khác", keys: ["MOI"] });
  assert.equal(extra.length, SETTING_GROUPS.length + 1);
});

test("Đọc số kiểu Việt Nam, tỷ lệ theo phần trăm", () => {
  assert.equal(parseSetting("ATTENDANCE_BONUS", "500.000"), "500000");
  assert.equal(parseSetting("ATTENDANCE_BONUS", "1.500.000"), "1500000");
  assert.equal(parseSetting("ATTENDANCE_BONUS", "500000"), "500000");
  assert.equal(parseSetting("STANDARD_WORK_DAYS", "25,5"), "25.5");
  assert.equal(parseSetting("SALE_COMMISSION_RATE", "7"), "0.07");
  assert.equal(parseSetting("SALE_COMMISSION_RATE", "5,5%"), "0.055");
  assert.equal(parseSetting("PT_NO_SHOW_COMMISSION_SHARE", "100"), "1");
  assert.equal(parseSetting("GYM_PHONE", " 024 3999 8888 "), "024 3999 8888");
});

test("Từ chối giá trị sai dạng hoặc làm hỏng phần khác của app", () => {
  for (const [key, value] of [
    ["SALE_COMMISSION_RATE", "0.05"], ["SALE_COMMISSION_RATE", "101"], ["SALE_COMMISSION_RATE", "abc"],
    ["ATTENDANCE_BONUS", "-1"], ["ATTENDANCE_BONUS", "5.00.000"], ["ATTENDANCE_BONUS", "1e5"],
    ["WORK_START_TIME", "25:00"], ["WORK_START_TIME", "8h"], ["PT_NO_SHOW_CHARGE", "2"],
    ["LOGIN_MAX_FAILS", "0"], ["STANDARD_WORK_DAYS", "0"],
  ]) assert.throws(() => parseSetting(key, value), BusinessError, `${key} = ${value}`);
});

test("Hiển thị, và bấm Lưu mà không sửa gì thì giá trị giữ nguyên", () => {
  assert.equal(showSetting("ATTENDANCE_BONUS", "300000", "đồng/tháng"), "300.000 đồng/tháng");
  assert.equal(showSetting("SALE_COMMISSION_RATE", "0.07", "tỷ lệ"), "7%");
  assert.equal(showSetting("PT_NO_SHOW_CHARGE", "0", "1 = có, 0 = không"), "Không");
  assert.equal(settingLabel("Hoa hồng sale trên tiền thực thu (điều chỉnh tăng)"), "Hoa hồng sale trên tiền thực thu");
  for (const [key, value] of [["SALE_COMMISSION_RATE", "0.055"], ["PT_COMMISSION_RATE", "0.4"], ["ATTENDANCE_BONUS", "1500000"], ["STANDARD_WORK_DAYS", "25.5"], ["WORK_START_TIME", "08:00"], ["PT_NO_SHOW_CHARGE", "1"], ["GYM_NAME", "MQ Fitness"]])
    assert.equal(parseSetting(key, settingInput(key, value)), value);
});
