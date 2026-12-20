/** Lỗi nghiệp vụ: thông điệp hiển thị được cho người dùng. */
export class BusinessError extends Error {}

export function assertBiz(cond: unknown, message: string): asserts cond {
  if (!cond) throw new BusinessError(message);
}
