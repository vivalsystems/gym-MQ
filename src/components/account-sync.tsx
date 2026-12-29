"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Các tab của một trình duyệt dùng chung phiên đăng nhập. Khi một tab đăng nhập tài khoản khác, các tab đang mở
 * vẫn vẽ tên cũ dù thao tác đã tính cho tài khoản mới. Component này báo cho các tab còn lại tải lại dữ liệu,
 * để tên và vai trò trên màn hình luôn đúng với tài khoản đang dùng.
 */
export function AccountSync({ storageKey, account }: { storageKey: string; account: string }) {
  const router = useRouter();
  useEffect(() => {
    // localStorage bị chặn (chế độ riêng tư) thì bỏ qua, tên sẽ đúng khi tải lại trang
    try {
      localStorage.setItem(storageKey, account);
    } catch {
      return;
    }
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const latest = localStorage.getItem(storageKey);
      if (latest && latest !== account) router.refresh();
    };
    window.addEventListener("storage", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("storage", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [storageKey, account, router]);
  return null;
}
