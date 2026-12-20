/**
 * Đặt mật khẩu cho tài khoản đăng nhập (dùng trên máy chủ sau khi seed: thay mật khẩu demo 123456).
 * Mật khẩu lấy từ biến môi trường GYM_MAT_KHAU_MOI (script PowerShell đặt từ ô nhập ẩn), không qua tham số dòng lệnh.
 *   npx tsx scripts/doi-mat-khau.ts admin letan ketoan pt1
 *   npx tsx scripts/doi-mat-khau.ts --tat-ca       (mọi tài khoản đang có)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";

async function main() {
  const pw = process.env.GYM_MAT_KHAU_MOI ?? "";
  if (pw.length < 10) {
    console.error("GYM_MAT_KHAU_MOI phải dài ít nhất 10 ký tự.");
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const users = args.includes("--tat-ca")
    ? (await db.user.findMany({ select: { username: true } })).map((u) => u.username)
    : args;
  if (!users.length) {
    console.error("Chưa nêu tài khoản. Ví dụ: npx tsx scripts/doi-mat-khau.ts admin letan");
    process.exit(1);
  }
  const hash = await bcrypt.hash(pw, 10);
  for (const username of users) {
    const r = await db.user.updateMany({ where: { username }, data: { passwordHash: hash } });
    console.log(r.count ? `Đã đặt mật khẩu: ${username}` : `Không có tài khoản: ${username}`);
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
