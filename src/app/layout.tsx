import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MST GRS | ระบบแก้ไขผลการเรียนคงค้างโรงเรียนเมืองสุราษฎร์ธานี",
  description: "ระบบจัดการผลการเรียนคงค้างและติดตามการแก้ไขผลการเรียน โรงเรียนเมืองสุราษฎร์ธานี",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "MST GRS", statusBarStyle: "default" },
  icons: { icon: "/icon.png", apple: "/apple-touch-icon.png" }
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-gray-100">{children}</body>
    </html>
  );
}
