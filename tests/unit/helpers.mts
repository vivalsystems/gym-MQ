/**
 * Hạ tầng kiểm thử tầng nghiệp vụ: mỗi file test dùng một CSDL SQLite riêng (tests/unit/.db/<tên>.db),
 * được tạo mới từ migration trước khi chạy, nên không ảnh hưởng dev.db và chạy song song được.
 */
import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";

export async function setupDb(name: string) {
  const dir = path.resolve("tests/unit/.db");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.db`);
  rmSync(file, { force: true });
  const url = `file:${file}`;
  process.env.DATABASE_URL = url;
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
  // Nạp db sau khi đã đặt DATABASE_URL
  const { db } = await import("../../src/lib/db");
  return db;
}

type Db = Awaited<ReturnType<typeof setupDb>>;

/** Tham số giống bảng GYM-TK-06, hiệu lực từ 01/01/2026; hoa hồng sale đổi 6% từ 01/12/2026. */
export async function seedBasics(db: Db) {
  const { vnDate } = await import("../../src/lib/dates");
  const from = vnDate(2026, 1, 1);
  const rows: [string, string][] = [
    ["SALE_COMMISSION_RATE", "0.05"],
    ["PT_COMMISSION_RATE", "0.4"],
    ["MAX_DISCOUNT_RATE", "0.2"],
    ["STANDARD_WORK_DAYS", "26"],
    ["WORK_START_TIME", "08:00"],
    ["LATE_GRACE_MINUTES", "10"],
    ["ATTENDANCE_BONUS", "300000"],
    ["ATTENDANCE_BONUS_DEDUCT_PER_LATE", "50000"],
    ["EXPIRY_WARNING_DAYS", "7"],
    ["GYM_NAME", "Test Gym"],
    ["FREEZE_MIN_DAYS", "7"],
    ["FREEZE_MAX_DAYS", "30"],
    ["FREEZE_MAX_TIMES", "2"],
    ["LOGIN_MAX_FAILS", "5"],
    ["LOGIN_MAX_FAILS_PER_IP", "20"],
    ["LOGIN_LOCK_MINUTES", "15"],
    ["PORTAL_ACTIVATION_HOURS", "48"],
    ["QR_TTL_SECONDS", "60"],
    ["SELF_BOOKING_DAYS_AHEAD", "7"],
    ["SELF_CANCEL_HOURS", "2"],
  ];
  for (const [key, value] of rows) {
    await db.setting.create({ data: { key, value, description: key, effectiveFrom: from } });
  }
  await db.setting.create({
    data: { key: "SALE_COMMISSION_RATE", value: "0.06", description: "tăng", effectiveFrom: vnDate(2026, 12, 1) },
  });
  const sale = await db.employee.create({
    data: { code: "NV001", fullName: "Sale A", position: "SALES", baseSalary: 6_000_000, allowance: 300_000, startDate: vnDate(2025, 1, 1) },
  });
  const trainer = await db.employee.create({
    data: { code: "NV002", fullName: "PT B", position: "TRAINER", baseSalary: 7_000_000, allowance: 500_000, startDate: vnDate(2025, 1, 1) },
  });
  const member = await db.member.create({ data: { code: "HV0001", fullName: "Hội viên A", phone: "0900000001" } });
  const member2 = await db.member.create({ data: { code: "HV0002", fullName: "Hội viên B", phone: "0900000002" } });
  const month = await db.package.create({ data: { code: "GOI01", name: "1 tháng", type: "MEMBERSHIP", durationDays: 30, price: 600_000, classAccess: "ALL" } });
  const pt12 = await db.package.create({ data: { code: "GOI02", name: "PT 3 buổi", type: "PT", durationDays: 60, sessions: 3, price: 900_000, classAccess: "ALL" } });
  return { sale, trainer, member, member2, month, pt12 };
}

/**
 * CSDL PostgreSQL cho kiểm thử tranh chấp (tests/pg). Xóa sạch schema public rồi chạy migration PostgreSQL.
 * Cần biến TEST_PG_URL (ví dụ postgresql://postgres:postgres@localhost:5432/gymtest). Không có thì trả null để bỏ qua.
 */
export async function setupPgDb() {
  const url = process.env.TEST_PG_URL;
  if (!url) return null;
  const { default: pg } = await import("pg");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await c.end();
  process.env.DATABASE_URL = url;
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
  const { db } = await import("../../src/lib/db");
  return db;
}
