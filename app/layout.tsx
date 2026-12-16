import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "مكرك | MAKRK",
  description: "منصة تحديات وألعاب جماعية تفاعلية",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}