import { Suspense } from "react";
import { getCurrentUser } from "@/src/lib/auth";
import { SideNavBar } from "@/src/components/side-nav-bar";
import LogoutButton from "@/src/components/auth/logout-button";
import { RiShutDownLine } from "react-icons/ri";

// layout ร่วมของทุก role: เมนูเลือกจาก user.role ใน SideNavBar
export default async function RoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Suspense fallback={<div className="bg-sidebar sticky top-0 h-screen w-0 shrink-0 lg:w-63" />}>
        <Nav />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div className="bg-sidebar-active sticky top-0 h-14" />}>
          <Top />
        </Suspense>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

async function Nav() {
  const user = await getCurrentUser();
  if (!user) return null; // page (rolePage) จะ redirect ไป /login เอง
  return <SideNavBar user={user} />;
}

async function Top() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    // มือถือ: เว้นซ้ายให้ปุ่มเมนูที่ลอยอยู่มุมซ้าย และซ่อนชื่อผู้ใช้ (ดูได้ในเมนู) ให้ชื่อระบบมีที่พอ
    <header className="bg-sidebar-active font-noto sticky top-0 z-20 flex h-14 items-center gap-4 pl-16 pr-4 font-medium text-white lg:px-6">
      <div className="min-w-0 flex-1 text-center text-md">ระบบแก้ไขผลการเรียนคงค้าง โรงเรียนเมืองสุราษฎร์ธานี</div>
      <div aria-hidden className="h-4 w-px shrink-0 bg-white/40 max-sm:hidden" />
      <span className="shrink-0 max-sm:hidden text-sm">{user.fullName}</span>
      <LogoutButton
        title="ออกจากระบบ"
        className="shrink-0 cursor-pointer rounded text-xl text-gray-200 transition-transform duration-200 hover:scale-125 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-70"
      >
        <RiShutDownLine />
      </LogoutButton>
    </header>
  );
}
