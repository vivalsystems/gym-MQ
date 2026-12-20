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
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3"],
  // Chạy sau reverse proxy (NAS, tên miền phụ): Server Actions so Origin với Host. Nếu proxy không chuyển đúng Host,
  // khai báo tên miền ngoài ở APP_HOST trong .env (ví dụ gym-test.vival.vn), đọc lúc build.
  experimental: {
    serverActions: {
      allowedOrigins: (process.env.APP_HOST ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    },
  },
};

export default nextConfig;
