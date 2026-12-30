import { db, type Tx } from "../db";
import { isPostgres } from "../db-kind";

/**
 * BR-23: tuần tự hóa các thao tác "kiểm tra rồi ghi" trên cùng một chủ thể (docs/adr/ADR-001).
 *
 * Vấn đề: PostgreSQL mặc định READ COMMITTED. Hai yêu cầu đến cùng lúc (hai lễ tân, bấm hai lần, mạng gửi lại)
 * đều đọc thấy "còn nợ 600.000 đ" hoặc "lớp còn 1 chỗ" rồi cùng ghi -> thu vượt công nợ, vượt sức chứa.
 *
 * Cách làm: đầu transaction khóa dòng đại diện chủ thể bằng SELECT ... FOR UPDATE. Yêu cầu thứ hai cùng chủ thể
 * phải chờ yêu cầu thứ nhất commit rồi mới đọc lại số liệu mới; chủ thể khác không bị chặn.
 *
 * SQLite (bản demo): mỗi lúc chỉ một transaction ghi và adapter Prisma xếp hàng các transaction, nên không cần khóa dòng.
 */
const LOCKABLE = {
  member: "Member",
  subscription: "Subscription",
  classSession: "ClassSession",
  employee: "Employee",
  payment: "Payment",
  registration: "OnlineRegistration",
  contactThread: "ContactThread",
  prospect: "Prospect",
} as const;

export type LockTarget = keyof typeof LOCKABLE;

export async function lockRow(tx: Tx, target: LockTarget, id: number) {
  if (!isPostgres) return;
  // Tên bảng lấy từ danh sách cố định ở trên (không từ dữ liệu người dùng); id truyền bằng tham số.
  await tx.$queryRawUnsafe(`SELECT 1 FROM "${LOCKABLE[target]}" WHERE "id" = $1 FOR UPDATE`, id);
}

/**
 * Khóa theo tên (không gắn với dòng nào), tự nhả khi transaction kết thúc. Dùng cho bộ sinh mã nghiệp vụ:
 * hai phiếu thu của hai đăng ký khác nhau không tranh nhau dòng nào nhưng tranh nhau "mã lớn nhất + 1".
 */
export async function lockName(tx: Tx, name: string) {
  if (!isPostgres) return;
  await tx.$queryRawUnsafe(`SELECT 1 FROM pg_advisory_xact_lock(hashtext($1))`, name);
}

/** Lỗi Prisma có mã (P2002 trùng khóa duy nhất, P2034 xung đột ghi/deadlock). */
export function prismaCode(e: unknown): string | undefined {
  return typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : undefined;
}

/** Lỗi trùng khóa duy nhất trên đúng (các) cột chỉ định. */
export function isUniqueViolation(e: unknown, field: string) {
  if (prismaCode(e) !== "P2002") return false;
  const meta = (e as { meta?: Record<string, unknown> }).meta ?? {};
  const text = JSON.stringify(meta);
  // Prisma 7 qua driver adapter có thể không điền meta.target; khi đó coi là trùng khóa nói chung.
  return text === "{}" || text.includes(field);
}

/**
 * Chạy transaction, thử lại tối đa `retries` lần khi CSDL báo deadlock/xung đột ghi (P2034).
 * Khóa dòng làm deadlock hiếm nhưng không bằng 0 (hai thao tác khóa hai dòng theo thứ tự ngược nhau);
 * CSDL hủy một bên, thử lại là cách xử lý chuẩn.
 */
export async function runTx<T>(fn: (tx: Tx) => Promise<T>, retries = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(fn, { maxWait: 10_000, timeout: 15_000 });
    } catch (e) {
      if (prismaCode(e) !== "P2034" || attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, 20 * attempt + Math.random() * 30));
    }
  }
}
