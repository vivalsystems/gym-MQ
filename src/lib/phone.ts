/** Số điện thoại gõ có dấu cách, dấu chấm hoặc +84 thì đưa về dạng 0xxxxxxxxx để so và lưu. */
export const normalizePhone = (raw: string) => raw.replace(/[\s.\-()]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");
