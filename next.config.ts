import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
