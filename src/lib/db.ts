import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";

// Prisma Client dùng chung (singleton) để tránh tạo nhiều kết nối khi Next.js hot-reload.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL ?? "file:./dev.db",
  });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** Kiểu của client trong transaction, dùng cho các hàm nghiệp vụ nhận `tx`. */
export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
