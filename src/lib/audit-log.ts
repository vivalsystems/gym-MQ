import type { SessionPayload } from "./session";
import { clientIp } from "./client-ip";
import { audit } from "./services/audit";

/** Ghi nhật ký cho thao tác của người dùng đang đăng nhập (dùng trong Server Action). */
export async function logAction(
  s: Pick<SessionPayload, "userId" | "username" | "role">,
  action: string,
  entity: string,
  entityId: string | number | null,
  summary: string,
  detail?: Record<string, unknown>,
) {
  await audit({ userId: s.userId, username: s.username, role: s.role }, action, entity, entityId, summary, detail, await clientIp().catch(() => null));
}
