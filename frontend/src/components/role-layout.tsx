import { Suspense } from "react";
import { getCurrentUser } from "@/src/lib/auth";
import { SideNavBar } from "@/src/components/side-nav-bar";

// layout ร่วมของทุก role: เมนูเลือกจาก user.role ใน SideNavBar
export default function RoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      {/* cacheComponents เปิดอยู่: ส่วนที่อ่าน cookie ต้องอยู่ใน Suspense */}
      <Suspense fallback={<div className="bg-sidebar sticky top-0 h-screen w-63 shrink-0" />}>
        <Nav />
      </Suspense>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}

async function Nav() {
  const user = await getCurrentUser();
  if (!user) return null; // page (rolePage) จะ redirect ไป /login เอง
  return <SideNavBar user={user} />;
}
