import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Login from "@/src/components/auth/login";
import { getCurrentUser } from "@/src/lib/auth/session";
import { ROLE_HOME } from "@/src/lib/domain";
import { ResetOnNavigate } from "@/src/components/reset-on-navigate";
import { StopPushOnThisDevice } from "@/src/components/pwa-setup";
import { SCHOOL_NAME, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/src/lib/site";

// หน้าเข้าสู่ระบบคือหน้าแรกที่ค้นเจอ: ใช้ title หลักของเว็บ (ไม่ตั้ง title) ให้มีชื่อระบบและชื่อโรงเรียน
// เนื้อหาเดียวกับหน้าแรก "/" (src/app/page.tsx): canonical ชี้ไปที่ "/" ให้ผลการค้นหาแสดง URL หน้าแรก
export const metadata: Metadata = { alternates: { canonical: "/" } };

// structured data (schema.org): บอก Google ว่าเป็นเว็บแอปด้านการศึกษาของโรงเรียน ชื่อเว็บในผลการค้นหาใช้ WebSite.name
const JSON_LD = [
  { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, alternateName: `ระบบแก้ไขผลการเรียนคงค้าง ${SCHOOL_NAME}`, url: SITE_URL, inLanguage: "th" },
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    inLanguage: "th",
    provider: { "@type": "HighSchool", name: SCHOOL_NAME },
  },
];

// เข้าสู่ระบบค้างไว้ (session ยังไม่เกิน 7 วัน) ไม่ต้อง login ซ้ำ
async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  return null;
}

const LoginPage = () => {
  return (
    <>
      {/* แทน < ด้วย \u003c: ข้อความใน JSON ปิดแท็ก script ไม่ได้ */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <StopPushOnThisDevice />
      <ResetOnNavigate>
        <Login />
      </ResetOnNavigate>
    </>
  );
};

export default LoginPage;