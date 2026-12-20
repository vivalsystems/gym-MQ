// Loại CSDL theo DATABASE_URL. Dùng chung cho db.ts, seed và các truy vấn tìm kiếm.
export const DATABASE_URL = process.env.DATABASE_URL ?? "file:./dev.db";
export const isPostgres = /^postgres(ql)?:\/\//.test(DATABASE_URL);

/**
 * Điều kiện "chứa chuỗi" không phân biệt hoa thường trên cả hai CSDL.
 * SQLite: LIKE đã không phân biệt hoa thường (chữ ASCII) và Prisma không có `mode`.
 * PostgreSQL: LIKE phân biệt hoa thường, cần `mode: "insensitive"` (ILIKE).
 */
export function textContains(q: string): { contains: string } {
  return (isPostgres ? { contains: q, mode: "insensitive" } : { contains: q }) as { contains: string };
}
