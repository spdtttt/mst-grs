import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth/session";
import { ROLE_HOME } from "@/src/lib/domain";
import { Loading } from "@/src/components/skeleton";

export default function Home() {
  // หน้านี้แค่ส่งต่อไปหน้าแรกของ role (ยังไม่รู้ role จึงไม่มีโครงหน้าให้แสดง): จอว่าง + แจ้งโปรแกรมอ่านหน้าจอ
  return (
    <Suspense fallback={<Loading />}>
      <RedirectToRoleHome />
    </Suspense>
  );
}

async function RedirectToRoleHome() {
  const user = await getCurrentUser();
  return redirect(user ? ROLE_HOME[user.role] : "/login");
}
