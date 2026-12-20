import type { Tx } from "../db";

// Sinh mã nghiệp vụ tăng dần: HV0001, DK000001, PT000001, NV001.
type CodeModel = "member" | "subscription" | "payment" | "employee" | "package";

const FORMAT: Record<CodeModel, { prefix: string; width: number }> = {
  member: { prefix: "HV", width: 4 },
  subscription: { prefix: "DK", width: 6 },
  payment: { prefix: "PT", width: 6 },
  employee: { prefix: "NV", width: 3 },
  package: { prefix: "GOI", width: 2 },
};

export async function nextCode(tx: Tx, model: CodeModel) {
  const { prefix, width } = FORMAT[model];
  // Mọi model trên đều có cột code; lấy mã lớn nhất hiện có rồi cộng 1.
  const delegate = tx[model] as unknown as {
    findFirst(args: object): Promise<{ code: string } | null>;
  };
  const last = await delegate.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const n = last ? Number(last.code.slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(width, "0");
}
