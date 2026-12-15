import type { Metadata } from "next";
import { Prompt, Roboto } from "next/font/google";
import "./globals.css";
import { PwaSetup } from "@/src/components/pwa-setup";

// ฟอนต์แบบเดียวกับเว็บ มก.: Roboto สำหรับตัวอังกฤษ ตัวไทยไม่มีใน Roboto จึงตกไปใช้ Prompt (ดู --font-sans ใน globals.css)
const roboto = Roboto({ subsets: ["latin"], variable: "--font-roboto" });
// Prompt ไม่ใช่ variable font ต้องระบุน้ำหนักที่ใช้: ปกติ, font-medium, font-semibold, font-bold
const prompt = Prompt({ subsets: ["thai"], weight: ["400", "500", "600", "700"], variable: "--font-prompt" });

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
      className={`${roboto.variable} ${prompt.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-gray-100">
        <PwaSetup />
        {children}
      </body>
    </html>
  );
}
