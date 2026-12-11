import { Suspense } from "react";
import { prisma } from "@/src/lib/prisma";
import { IS_ACADEMIC } from "@/src/lib/accounts/academics";
import { AcademicForm } from "@/src/components/admin/academic-form";
import { AcademicTable } from "@/src/components/admin/academic-table";
import { Loading, AdminListSkeleton } from "@/src/components/skeleton";

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
// 2 query ยิงพร้อมกัน: รายชื่อฝ่ายวัดผล และครูที่ยังเลือกได้ (ไม่ส่งเลขบัตร/hash รหัสผ่านไปที่ client)
async function AcademicSection(): Promise<React.JSX.Element> {
  const [rows, teachers] = await Promise.all([
    prisma.account.findMany({
      where: IS_ACADEMIC,
      select: {
        id: true, role: true, namePrefix: true, firstName: true, lastName: true, fullName: true,
        learningSubjectGroup: true, password: true,
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
    prisma.account.findMany({
      where: { role: "teacher", extraRoles: { none: { role: "academic" } } },
      select: { id: true, fullName: true, learningSubjectGroup: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
  ]);
  const academics = rows.map(({ role, password, ...a }) => ({ ...a, isTeacher: role === "teacher", registered: password !== null }));
  const teacherOptions = teachers.map((t) => ({
    value: t.id,
    label: t.learningSubjectGroup ? `${t.fullName} (${t.learningSubjectGroup})` : t.fullName,
  }));

  return (
    <>
      <section className="mt-6">
        <AcademicForm teachers={teacherOptions} />
      </section>
      <section className="mt-6 bg-white">
        <h2 className="text-ink px-6 pt-6 pb-4 text-lg font-medium">
          ฝ่ายวัดผลทั้งหมด <span className="text-muted text-sm">({academics.length} คน)</span>
        </h2>
        {academics.length === 0 ? (
          <p className="text-muted px-6 pb-6 text-sm">ยังไม่มีฝ่ายวัดผล เพิ่มได้จากฟอร์มด้านบน</p>
        ) : (
          <AcademicTable academics={academics} />
        )}
      </section>
    </>
  );
}

export default function Academics(): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายชื่อฝ่ายวัดผล</p>
      </header>
      {/* ฟอร์มอยู่ใน Suspense ด้วย: รายชื่อครูที่เลือกได้มาจาก DB */}
      {/* ฟอร์มและตารางอยู่ใน Suspense เดียวกัน: โครงหน้ามีทั้งสองอย่าง */}
      <Suspense
        fallback={
          <div className="mt-6">
            <Loading>
              <AdminListSkeleton importBox={false} />
            </Loading>
          </div>
        }
      >
        <AcademicSection />
      </Suspense>
    </main>
  );
}
