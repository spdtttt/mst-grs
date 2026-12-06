import { Suspense, type ComponentType } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, type User } from "@/src/lib/auth/session";
import { ROLE_HOME, type Role } from "@/src/lib/domain";
import { ResetOnNavigate } from "@/src/components/reset-on-navigate";

// role มาจาก session ฝั่ง backend: เข้าหน้าของ role อื่นจะถูกส่งกลับหน้าของตัวเอง
export function rolePage(role: Role, Page: ComponentType<{ user: User }>) {
  async function Guard() {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (user.role !== role) redirect(ROLE_HOME[user.role]);
    return (
      <ResetOnNavigate>
        <Page user={user} />
      </ResetOnNavigate>
    );
  }
  return function RolePage() {
    return (
      <Suspense fallback={<p className="p-8 text-gray-400">กำลังโหลด...</p>}>
        <Guard />
      </Suspense>
    );
  };
}
