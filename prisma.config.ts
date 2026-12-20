// Cấu hình Prisma CLI. Chọn schema và thư mục migration theo DATABASE_URL:
// - file:...          -> SQLite (bản demo trên máy sinh viên): prisma/schema.prisma, prisma/migrations
// - postgres(ql)://... -> PostgreSQL (máy chủ DEV/TEST/DEMO): prisma/postgresql/
// prisma/postgresql/schema.prisma sinh từ prisma/schema.prisma (npm run db:pg-schema), không sửa tay.
import "dotenv/config";
import { defineConfig } from "prisma/config";

const url = process.env["DATABASE_URL"];
const isPg = /^postgres(ql)?:\/\//.test(url ?? "");

export default defineConfig({
  schema: isPg ? "prisma/postgresql/schema.prisma" : "prisma/schema.prisma",
  migrations: {
    path: isPg ? "prisma/postgresql/migrations" : "prisma/migrations",
  },
  datasource: {
    url,
  },
});
