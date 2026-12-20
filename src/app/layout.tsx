import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GymApp - Quản lý phòng gym",
  description: "Đồ án tốt nghiệp: Quản lý phòng Gym bằng webapp",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
