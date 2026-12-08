import { Suspense, type ComponentType } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, type User } from "@/src/lib/auth/session";
import { ROLE_HOME, type Role } from "@/src/lib/domain";
import { ResetOnNavigate } from "@/src/components/reset-on-navigate";
import type { SearchParams } from "@/src/lib/paging";

// role มาจาก session ฝั่ง backend: เข้าหน้าของ role อื่นจะถูกส่งกลับหน้าของตัวเอง
// searchParams ส่งต่อให้หน้าที่กรอง/แบ่งหน้าตารางฝั่ง server (หน้าอื่นไม่ต้องรับ)
export function rolePage(
  role: Role,
  Page: ComponentType<{ user: User; searchParams: SearchParams }>,
): (props: { searchParams: SearchParams }) => React.JSX.Element {
  async function Guard({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (user.role !== role) redirect(ROLE_HOME[user.role]);
    return (
      <ResetOnNavigate>
        <Page user={user} searchParams={searchParams} />
      </ResetOnNavigate>
    );
  }
  return function RolePage({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
    return (
      <Suspense fallback={<p className="p-8 text-gray-400">กำลังโหลด...</p>}>
        <Guard searchParams={searchParams} />
      </Suspense>
    );
  };
}
