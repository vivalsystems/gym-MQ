import { ActionForm } from "@/components/action-form";
import { Badge, Card } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { issuePortalCodeAction, setPortalActiveAction } from "../actions";

type Account = { isActive: boolean; activationExpiresAt: Date | null; lastLoginAt: Date | null };

/** BR-28: lễ tân cấp mã kích hoạt, khóa/mở khóa tài khoản cổng của hội viên. */
export function PortalAccountCard({ memberId, memberActive, account }: { memberId: number; memberActive: boolean; account: Account | null }) {
  const waiting = account?.activationExpiresAt;
  const status = !account
    ? { tone: "slate", label: "Chưa cấp" }
    : !account.isActive
      ? { tone: "red", label: "Đã khóa" }
      : waiting
        ? { tone: "amber", label: "Chờ kích hoạt" }
        : { tone: "green", label: "Đang dùng" };
  return (
    <Card title="Cổng hội viên" actions={<Badge tone={status.tone}>{status.label}</Badge>}>
      <p className="mb-3 text-sm text-slate-600">
        {waiting
          ? `Mã kích hoạt có hiệu lực đến ${fmtDateTime(waiting)}.`
          : account
            ? `Đăng nhập gần nhất: ${account.lastLoginAt ? fmtDateTime(account.lastLoginAt) : "chưa có"}.`
            : "Cấp mã để hội viên tự đặt mật khẩu, xem gói, đặt lớp và lấy mã QR check-in tại /hoi-vien."}
      </p>
      <div className="flex flex-wrap gap-3">
        {memberActive && account?.isActive !== false && (
          <ActionForm
            action={issuePortalCodeAction.bind(null, memberId)}
            submitLabel={account ? "Cấp lại mã" : "Cấp mã kích hoạt"}
            variant={account ? "secondary" : "primary"}
            confirm={account && !waiting ? "Cấp lại mã sẽ xóa mật khẩu hiện tại và đăng xuất hội viên trên mọi thiết bị. Tiếp tục?" : undefined}
          ><></></ActionForm>
        )}
        {account && (
          <ActionForm key={String(account.isActive)} action={setPortalActiveAction.bind(null, memberId, !account.isActive)} submitLabel={account.isActive ? "Khóa" : "Mở khóa"} variant="secondary"><></></ActionForm>
        )}
      </div>
    </Card>
  );
}
