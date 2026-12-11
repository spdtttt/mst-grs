import { Suspense, type ComponentType } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, type User } from "@/src/lib/auth/session";
import { ROLE_HOME, type Role } from "@/src/lib/domain";
import { ResetOnNavigate } from "@/src/components/reset-on-navigate";
import { SystemClosed } from "@/src/components/system-closed";
import { checkSystemOpen } from "@/src/lib/open-period";
import type { SearchParams } from "@/src/lib/paging";
import { PageSkeleton } from "@/src/components/skeleton";

// role มาจาก session ฝั่ง backend: เข้าหน้าของ role อื่นจะถูกส่งกลับหน้าของตัวเอง
// searchParams ส่งต่อให้หน้าที่กรอง/แบ่งหน้าตารางฝั่ง server (หน้าอื่นไม่ต้องรับ)
// params: ค่าจาก dynamic segment เช่น [id] ต้อง await ภายใต้ Suspense ข้างล่าง (cacheComponents ไม่มี generateStaticParams)
type Params = Promise<Record<string, string>>;

// skeleton: โครงทั้งหน้าระหว่างเช็ค session = <PageSkeleton> + ชิ้นเดียวกับ fallback ใน Suspense ของหน้า (รูปร่างไม่เปลี่ยนกลางทาง)
// ไม่ส่ง = หัวข้อหน้าอย่างเดียว
export function rolePage(
  role: Role,
  Page: ComponentType<{ user: User; searchParams: SearchParams; params: Params }>,
  skeleton?: React.ReactNode,
): (props: { searchParams: SearchParams; params: Params }) => React.JSX.Element {
  async function Guard({ searchParams, params }: { searchParams: SearchParams; params: Params }): Promise<React.JSX.Element> {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (user.role !== role) redirect(ROLE_HOME[user.role]);
    // เช็คหลัง redirect ข้างบน: ผู้ที่ยังไม่ login ยังถูกส่งไป /login ได้แม้อ่านตั้งค่าไม่ได้ (admin ไม่ query เพิ่ม)
    // นอกช่วงเปิดระบบ: แสดงหน้าแจ้งแทนเนื้อหา (ไม่ redirect: partialPrefetching) คนที่ login ค้างไว้ก็เข้าไม่ได้ทันที
    const closed = await checkSystemOpen(user.role);
    if (closed) return <SystemClosed message={closed} />;
    return (
      <ResetOnNavigate>
        <Page user={user} searchParams={searchParams} params={params} />
      </ResetOnNavigate>
    );
  }
  return function RolePage({ searchParams, params }: { searchParams: SearchParams; params: Params }): React.JSX.Element {
    return (
      <Suspense fallback={skeleton ?? <PageSkeleton />}>
        <Guard searchParams={searchParams} params={params} />
      </Suspense>
    );
  };
}
