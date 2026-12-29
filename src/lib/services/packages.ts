import { db } from "../db";
import { packageSummary } from "../package-access";

/** Tên các loại lớp nhóm theo id, để đổi classAccess của gói thành chữ (BR-38). */
export async function classTypeNames() {
  return new Map((await db.classType.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } })).map((t) => [t.id, t.name]));
}

export type PackageOption = { id: number; name: string; type: string; price: number; gymAccess: boolean; classAccess: string; summary: string };

/** Gói đang bán kèm một dòng mô tả quyền, cho trang đăng ký và trang duyệt (BR-36). */
export async function packageOptions(): Promise<PackageOption[]> {
  const [packages, names] = await Promise.all([db.package.findMany({ where: { isActive: true }, orderBy: [{ price: "asc" }, { id: "asc" }] }), classTypeNames()]);
  return packages.map((p) => ({ id: p.id, name: p.name, type: p.type, price: p.price, gymAccess: p.gymAccess, classAccess: p.classAccess, summary: packageSummary(p, names) }));
}
