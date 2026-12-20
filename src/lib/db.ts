import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { DATABASE_URL, isPostgres } from "@/lib/db-kind";

// Prisma Client dùng chung (singleton) để tránh tạo nhiều kết nối khi Next.js hot-reload.
// SQLite (file:...) cho bản demo trên máy sinh viên; PostgreSQL cho máy chủ (docs/trien-khai/may-chu-win10.md).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

type AdapterFactory = NonNullable<ConstructorParameters<typeof PrismaClient>[0]["adapter"]>;

/**
 * Nạp adapter SQLite lúc chạy, không qua bundler: gói @prisma/adapter-better-sqlite3 (kèm better-sqlite3, cần biên
 * dịch native) là optionalDependencies, có thể không cài được trên máy chủ Windows mà máy chủ cũng không cần.
 */
function sqliteAdapter(url: string): AdapterFactory {
  const { createRequire } = process.getBuiltinModule("node:module");
  const req = createRequire(`${process.cwd()}/package.json`);
  let mod: { PrismaBetterSqlite3: new (o: { url: string }) => AdapterFactory };
  try {
    mod = req("@prisma/adapter-better-sqlite3");
  } catch {
    throw new Error(
      "DATABASE_URL là SQLite nhưng chưa cài được @prisma/adapter-better-sqlite3. Chạy npm install, hoặc dùng PostgreSQL.",
    );
  }
  return new mod.PrismaBetterSqlite3({ url });
}

function createClient() {
  const adapter = isPostgres ? new PrismaPg({ connectionString: DATABASE_URL }) : sqliteAdapter(DATABASE_URL);
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** Kiểu của client trong transaction, dùng cho các hàm nghiệp vụ nhận `tx`. */
export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
