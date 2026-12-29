import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mã của lần build, ghi cứng vào cả mã trình duyệt lẫn mã máy chủ. Hai bên khác nhau: trang đang mở là bản cũ (ActionForm).
  env: { APP_BUILD: Date.now().toString(36) },
  // Ứng dụng quản trị nội bộ: mọi trang đều đọc dữ liệu động theo phiên đăng nhập,
  // nên tắt Cache Components để mô hình render đơn giản, dễ giải thích.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3"],
  // Chạy sau reverse proxy (NAS, tên miền phụ): Server Actions so Origin với Host. Nếu proxy không chuyển đúng Host,
  // khai báo tên miền ngoài ở APP_HOST trong .env (ví dụ mq-test.vival.vn), đọc lúc build.
  experimental: {
    serverActions: {
      allowedOrigins: (process.env.APP_HOST ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    },
  },
};

export default nextConfig;
