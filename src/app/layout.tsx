import type { Metadata } from "next";
import { Prompt, Roboto } from "next/font/google";
import "./globals.css";
import { PwaSetup } from "@/src/components/pwa-setup";
import { SHARE_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/src/lib/site";

// ฟอนต์แบบเดียวกับเว็บ มก.: Roboto สำหรับตัวอังกฤษ ตัวไทยไม่มีใน Roboto จึงตกไปใช้ Prompt (ดู --font-sans ใน globals.css)
const roboto = Roboto({ subsets: ["latin"], variable: "--font-roboto" });
// Prompt ไม่ใช่ variable font ต้องระบุน้ำหนักที่ใช้: ปกติ, font-medium, font-semibold, font-bold
const prompt = Prompt({ subsets: ["thai"], weight: ["400", "500", "600", "700"], variable: "--font-prompt" });

// SEO: หน้าสาธารณะ (login, register, privacy) ให้ค้นเจอ, หน้าของแต่ละ role กันไว้ใน robots.txt (src/app/robots.ts)
// title ของหน้าย่อยต่อท้ายด้วย "| MST GRS" (template), metadataBase ทำให้ลิงก์รูป/canonical เป็น URL เต็ม
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  // ตอนแชร์ลิงก์ใน LINE / Facebook / X
  openGraph: {
    type: "website",
    locale: "th_TH",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SHARE_IMAGE],
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION, images: [SHARE_IMAGE.url] },
  appleWebApp: { capable: true, title: "MST GRS", statusBarStyle: "default" },
  icons: { icon: "/icon.png", apple: "/apple-touch-icon.png" }
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={`${roboto.variable} ${prompt.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-gray-100">
        <PwaSetup />
        {children}
      </body>
    </html>
  );
}
