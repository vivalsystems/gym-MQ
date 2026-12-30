import { addDays } from "./dates";

// Quyền của gói tập (BR-38, ADR-017). Không phụ thuộc CSDL nên dùng được cả ở trình duyệt.

export const ALL_CLASSES = "ALL";
export const NO_CLASS = "NONE";

/** gymAccess = gồm tập tự do. classAccess = "ALL" | "NONE" | danh sách id loại lớp "1,6". */
export type Access = { gymAccess: boolean; classAccess: string };
export type PackageLike = Access & { id: number; name: string; type: string };

export const classIds = (classAccess: string) => (classAccess === ALL_CLASSES || classAccess === NO_CLASS ? [] : classAccess.split(",").map(Number));
export const encodeClassIds = (ids: number[]) => (ids.length ? [...new Set(ids)].sort((a, b) => a - b).join(",") : NO_CLASS);

/** Gói có cho học loại lớp này không. */
export const coversClass = (a: Access, classTypeId: number) => a.classAccess === ALL_CLASSES || classIds(a.classAccess).includes(classTypeId);

/** Mọi quyền của `b` đều đã có trong `a`. */
function includesAccess(a: Access, b: Access) {
  if (b.gymAccess && !a.gymAccess) return false;
  if (b.classAccess === ALL_CLASSES) return a.classAccess === ALL_CLASSES;
  return classIds(b.classAccess).every((id) => coversClass(a, id));
}

/** Hai gói không mua cùng một lần: hai gói PT, hoặc hai gói thời hạn mà gói này đã gồm hết quyền của gói kia. */
export function conflicts(a: PackageLike, b: PackageLike) {
  if (a.type !== b.type) return false;
  return a.type === "PT" || includesAccess(a, b) || includesAccess(b, a);
}

export type HeldSub = Access & { code: string; packageName: string; packageType: string; startDate: Date; endDate: Date; sessionsLeft: number | null };

/**
 * Ngày bắt đầu của gói mua thêm (BR-36). Gói thời hạn đang có đã gồm hết quyền của gói mới thì gói mới nối tiếp sau ngày
 * hết hạn, để khách không trả tiền hai lần cho cùng một khoảng thời gian. Gói PT tính theo buổi nên không cần nối tiếp.
 */
export function startAfterHeld(pkg: Access & { type: string }, wanted: Date, held: HeldSub[]): { startDate: Date; after: HeldSub | null } {
  let startDate = wanted;
  let after: HeldSub | null = null;
  const covering = pkg.type === "PT" ? [] : held.filter((h) => h.packageType === pkg.type && includesAccess(h, pkg));
  for (;;) {
    const h = covering.find((x) => x.startDate <= startDate && x.endDate >= startDate);
    if (!h) return { startDate, after };
    after = h;
    startDate = addDays(h.endDate, 1);
  }
}

/** Trả về lỗi tiếng Việt, hoặc null nếu các gói mua cùng nhau được. */
export function comboError(packages: PackageLike[]): string | null {
  if (packages.length === 0) return "Chọn ít nhất một gói tập";
  for (const [i, a] of packages.entries()) {
    const b = packages.slice(i + 1).find((x) => conflicts(a, x));
    if (b) return a.type === "PT" ? "Mỗi lần đăng ký chỉ chọn một gói PT" : `${a.name} và ${b.name} trùng quyền, chỉ chọn một`;
  }
  return null;
}

/**
 * Nhóm gói dùng để xét gia hạn (BR-06, BR-29): gói tập tự do nối tiếp gói tập tự do, gói Yoga nối tiếp gói Yoga.
 * Không so classAccess của gói tập tự do, vì gói bán trước BR-38 gồm mọi lớp còn gói bán sau thì không.
 */
export const renewalKind = (s: Access & { packageType: string }) => `${s.packageType}|${s.gymAccess ? "GYM" : s.classAccess}`;

/**
 * Quyền của gói mới khách đang có sẵn nhờ một gói KHÁC loại (gói cũ học được mọi lớp, khách chọn thêm Kickboxing): trả về gói đó.
 * Gia hạn cùng loại (Gói 6 tháng tiếp Gói 6 tháng) không tính, trả về null. Trang duyệt dùng để tự bỏ tích (BR-36).
 */
export function ownedBy(pkg: Access & { type: string }, wanted: Date, held: HeldSub[]): HeldSub | null {
  const kind = renewalKind({ ...pkg, packageType: pkg.type });
  return held.some((h) => renewalKind(h) === kind) ? null : startAfterHeld(pkg, wanted, held).after;
}

/** "Tập tự do", "Lớp Yoga", "Tập tự do và mọi lớp nhóm"... `names` = tên các loại lớp theo id. */
export function accessText(a: Access, names: Map<number, string>) {
  const ids = classIds(a.classAccess);
  const classes = a.classAccess === ALL_CLASSES ? "mọi lớp nhóm" : ids.length ? `lớp ${ids.map((id) => names.get(id) ?? `#${id}`).join(", ")}` : null;
  const text = [a.gymAccess && "tập tự do", classes].filter(Boolean).join(" và ") || "không kèm quyền vào tập";
  return text[0].toUpperCase() + text.slice(1);
}

/** Một dòng mô tả gói cho khách: "Lớp Yoga trong 30 ngày". */
export function packageSummary(p: Access & { type: string; durationDays: number; sessions: number | null }, names: Map<number, string>) {
  if (p.type !== "PT") return `${accessText(p, names)} trong ${p.durationDays} ngày`;
  const extra = p.classAccess === NO_CLASS ? "" : `, kèm ${accessText({ gymAccess: false, classAccess: p.classAccess }, names).toLowerCase()}`;
  return `Tập riêng với HLV, ${p.sessions} buổi trong ${p.durationDays} ngày${extra}`;
}
