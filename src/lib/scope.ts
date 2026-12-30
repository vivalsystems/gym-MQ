import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { SessionPayload } from "./session";

/**
 * BR-25: phạm vi dữ liệu theo bản ghi (record-level authorization), bổ sung cho ma trận quyền theo route.
 * Ma trận ROUTE_ROLES trả lời "vai trò này có vào được trang /members không";
 * hàm ở đây trả lời "trong trang đó, người này được thấy những bản ghi nào".
 * Mọi truy vấn danh sách và chi tiết đều ghép điều kiện này, nên đổi id trên URL (IDOR, OWASP A01) cũng chỉ ra 404.
 *
 * - TRAINER: chỉ hội viên/đăng ký mình đang phụ trách PT (đăng ký có trainerId = mình, còn hiệu lực hoặc đang bảo lưu).
 * - SALES: chỉ đăng ký do mình bán (BR-21). Danh sách hội viên giữ nguyên để tra cứu khách cũ khi tư vấn.
 * - Vai trò khác: không giới hạn (undefined).
 * Docs: docs/adr/ADR-004-pham-vi-du-lieu.md
 */
const ASSIGNED = ["ACTIVE", "FROZEN"];

export function memberScope(s: SessionPayload): Prisma.MemberWhereInput | undefined {
  if (s.role === "TRAINER") {
    return { subscriptions: { some: { trainerId: s.employeeId ?? -1, status: { in: ASSIGNED } } } };
  }
  return undefined;
}

export function subscriptionScope(s: SessionPayload): Prisma.SubscriptionWhereInput | undefined {
  if (s.role === "TRAINER") return { trainerId: s.employeeId ?? -1 };
  if (s.role === "SALES") return { saleEmployeeId: s.employeeId ?? -1 };
  return undefined;
}

/** BR-41: Sale chỉ thấy khách tiềm năng mình phụ trách. */
export function prospectScope(s: Pick<SessionPayload, "role" | "employeeId">): Prisma.ProspectWhereInput | undefined {
  return s.role === "SALES" ? { ownerId: s.employeeId ?? -1 } : undefined;
}

/** Ghép điều kiện phạm vi với điều kiện của trang. */
export function within<T extends object>(scope: T | undefined, where: T | undefined): T | undefined {
  if (!scope) return where;
  if (!where) return scope;
  return { AND: [scope, where] } as T;
}
