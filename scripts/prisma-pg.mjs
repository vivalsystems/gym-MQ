// Sinh prisma/postgresql/schema.prisma từ prisma/schema.prisma (nguồn chuẩn, SQLite).
// Hai tệp chỉ khác provider và đường dẫn output; KHÔNG sửa tay tệp PostgreSQL.
//   node scripts/prisma-pg.mjs           ghi lại tệp PostgreSQL
//   node scripts/prisma-pg.mjs --check   báo lỗi (mã 1) nếu tệp PostgreSQL lệch nguồn
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "prisma", "schema.prisma");
const dst = join(root, "prisma", "postgresql", "schema.prisma");

let text = readFileSync(src, "utf8").replace(/\r\n/g, "\n");
const before = text;
text = text.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
text = text.replace(/output\s*=\s*"\.\.\/src\/generated\/prisma"/, 'output   = "../../src/generated/prisma"');
if (text === before || !text.includes('"postgresql"') || !text.includes("../../src/generated/prisma")) {
  console.error("Không tìm thấy provider \"sqlite\" hoặc output ../src/generated/prisma trong prisma/schema.prisma");
  process.exit(1);
}
const out =
  "// TỆP SINH TỰ ĐỘNG từ prisma/schema.prisma bằng `npm run db:pg-schema`. Không sửa tay.\n" + text;

if (process.argv.includes("--check")) {
  const cur = existsSync(dst) ? readFileSync(dst, "utf8").replace(/\r\n/g, "\n") : "";
  if (cur !== out) {
    console.error("prisma/postgresql/schema.prisma lệch nguồn: chạy npm run db:pg-schema rồi tạo migration PostgreSQL.");
    process.exit(1);
  }
  console.log("prisma/postgresql/schema.prisma khớp nguồn.");
} else {
  mkdirSync(dirname(dst), { recursive: true });
  writeFileSync(dst, out);
  console.log("Đã ghi prisma/postgresql/schema.prisma");
}
