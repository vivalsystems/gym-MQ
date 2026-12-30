"use client";

import { useEffect } from "react";
import { seenAction } from "./actions";

/** Báo máy chủ hội viên đã mở xem trả lời. Làm sau khi trang hiện, vì lúc dựng trang không được ghi CSDL. */
export function MarkSeen() {
  useEffect(() => {
    seenAction().catch(() => {});
  }, []);
  return null;
}
