import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addMonthsPeriod, diffDays, parseDateInput, parseDateTimeInput, periodOf, periodRange, startOfDay, startOfWeek, toDateInput, vnDate, vnParts,
} from "../../src/lib/dates";
import { fmtDate, money, pct } from "../../src/lib/format";

test("Ngày giờ quy về múi giờ Việt Nam (UTC+7)", () => {
  // 23:30 UTC ngày 31/12/2026 = 06:30 ngày 01/01/2027 giờ VN
  const d = new Date("2026-12-31T23:30:00Z");
  assert.equal(periodOf(d), "2027-01");
  assert.equal(toDateInput(startOfDay(d)), "2027-01-01");
  assert.equal(vnParts(d).hour, 6);
});

test("Kỳ lương: đầu kỳ, đầu kỳ sau, ngày cuối kỳ, qua năm", () => {
  const r = periodRange("2026-12");
  assert.equal(toDateInput(r.from), "2026-12-01");
  assert.equal(toDateInput(r.to), "2027-01-01");
  assert.equal(toDateInput(r.lastDay), "2026-12-31");
  assert.equal(addMonthsPeriod("2026-12", 1), "2027-01");
  assert.equal(addMonthsPeriod("2026-01", -1), "2025-12");
});

test("Đọc giá trị ô nhập ngày/giờ theo giờ VN", () => {
  assert.equal(parseDateInput("2026-12-20").toISOString(), "2026-12-19T17:00:00.000Z");
  assert.equal(parseDateTimeInput("2026-12-20T08:15").toISOString(), "2026-12-20T01:15:00.000Z");
  assert.equal(diffDays(vnDate(2026, 12, 20), vnDate(2026, 12, 27, 23, 59)), 7);
  assert.equal(toDateInput(startOfWeek(vnDate(2026, 12, 20))), "2026-12-14"); // CN 20/12 -> thứ Hai 14/12
});

test("Định dạng tiền, ngày, tỷ lệ theo chuẩn Việt Nam", () => {
  assert.equal(money(1500000), "1.500.000 đ");
  assert.equal(fmtDate(vnDate(2026, 3, 5)), "05/03/2026");
  assert.equal(pct(0.05), "5%");
});
