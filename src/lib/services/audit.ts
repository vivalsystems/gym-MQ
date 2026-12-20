import { db } from "../db";

export type AuditActor = { userId: number | null; username: string; role: string | null } | null;

/**
 * Ghi nhật ký thao tác (chỉ thêm, không sửa/xóa). Gọi ở tầng Server Action sau khi thao tác thành công,
 * vì ở đó mới biết người thực hiện. Lỗi ghi nhật ký không làm hỏng thao tác chính.
 */
export async function audit(
  actor: AuditActor,
  action: string,
  entity: string,
  entityId: string | number | null,
  summary: string,
  detail?: Record<string, unknown>,
  ip?: string | null,
) {
  try {
    await db.auditLog.create({
      data: {
        userId: actor?.userId ?? null,
        username: actor?.username ?? "hệ thống",
        role: actor?.role ?? null,
        action,
        entity,
        entityId: entityId == null ? null : String(entityId),
        summary,
        detail: detail ? JSON.stringify(detail) : null,
        ip: ip ?? null,
      },
    });
  } catch (e) {
    console.error("[audit] không ghi được nhật ký", e);
  }
}
