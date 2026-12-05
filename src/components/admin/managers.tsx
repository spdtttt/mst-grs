import { Suspense } from "react";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { ManagerForm } from "@/src/components/admin/manager-form";
import { ManagerTable } from "@/src/components/admin/manager-table";

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
async function ManagerList(): Promise<React.JSX.Element> {
  const managers = await prisma.account.findMany({
    where: { role: "manager" },
    select: { id: true, namePrefix: true, firstName: true, lastName: true, fullName: true, username: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });

  return (
    <div className="bg-white">
      <h2 className="text-ink px-6 pt-6 pb-4 text-lg font-medium">
        บัญชีผู้บริหารทั้งหมด <span className="text-muted text-sm">({managers.length} บัญชี)</span>
      </h2>
      {managers.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ยังไม่มีบัญชีผู้บริหาร เพิ่มได้จากฟอร์มด้านบน</p>
      ) : (
        <ManagerTable managers={managers} />
      )}
    </div>
  );
}

export default function Managers({ user }: { user: User }) {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายชื่อบัญชีผู้บริหาร</p>
      </header>
      <section className="mt-6">
        <ManagerForm />
      </section>
      <section className="mt-6">
        <Suspense fallback={<p className="text-muted text-sm">กำลังโหลดรายชื่อ...</p>}>
          <ManagerList />
        </Suspense>
      </section>
    </main>
  );
}
