import { Suspense, type ComponentType } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, type User } from "@/src/lib/auth";
import type { Role } from "@/src/lib/domain";
import StudentPage from "@/src/components/student-page";
import TeacherPage from "@/src/components/teacher-page";
import AcademicPage from "@/src/components/academic-page";
import AdminPage from "@/src/components/admin-page";
import ManagerPage from "@/src/components/manager-page";

// role มาจาก session ฝั่ง backend จึงเห็นได้เฉพาะหน้าของ role ที่ใช้เข้าสู่ระบบ
const PAGES: Record<Role, ComponentType<{ user: User }>> = {
  student: StudentPage,
  teacher: TeacherPage,
  academic: AcademicPage,
  admin: AdminPage,
  manager: ManagerPage,
};

export default function Home() {
  return (
    <Suspense fallback={<p className="p-8 text-gray-400">กำลังโหลด...</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const Page = PAGES[user.role];
  return <Page user={user} />;
}
