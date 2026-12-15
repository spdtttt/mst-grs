import { Suspense } from "react";
import { getCurrentUser } from "@/src/lib/auth/session";
import { MenuButton, SideNavBar } from "@/src/components/side-nav-bar";
import LogoutButton from "@/src/components/auth/logout-button";
import { RiShutDownLine } from "react-icons/ri";
import { NotificationBell } from "@/src/components/notification-bell";
import { NotificationPrompt } from "@/src/components/notification-prompt";
import { StopPushOnThisDevice } from "@/src/components/pwa-setup";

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
    // มือถือ: ปุ่มเมนูอยู่ซ้ายสุดของ header และซ่อนชื่อผู้ใช้ (ดูได้ในเมนู) ให้ชื่อระบบมีที่พอ
    <header className="sticky top-0 z-20 text-white">
      <div className="bg-sidebar-active flex items-center gap-4 py-5 pl-3 pr-4 lg:px-6">
        <MenuButton />
        <div className="min-w-0 flex-1 text-center text-md">ระบบแก้ไขผลการเรียนคงค้าง โรงเรียนเมืองสุราษฎร์ธานี</div>
        <div aria-hidden className="h-4 w-px shrink-0 bg-white/40 max-sm:hidden" />
        <span className="shrink-0 max-sm:hidden text-sm">{user.fullName}</span>
        {/* กระดิ่งและ popup หลัง sign in: แจ้งเตือนเฉพาะนักเรียนและครู (role อื่นไม่มีการแจ้งเตือน) */}
        {user.role === "student" || user.role === "teacher" ? (
          <>
            <NotificationBell />
            <NotificationPrompt />
          </>
        ) : (
          <StopPushOnThisDevice />
        )}
        <LogoutButton
          title="ออกจากระบบ"
          className="shrink-0 cursor-pointer rounded text-xl text-gray-200 transition-transform duration-200 hover:scale-125 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-70"
        >
          <RiShutDownLine />
        </LogoutButton>
      </div>
  
      <div className="bg-topbar-strip text-topbar-strip-ink px-4 py-2 text-center text-sm sm:hidden">
        {user.studentCode && `${user.studentCode} `}
        {user.fullName}
      </div>
    </header>
  );
}
