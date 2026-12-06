import { Suspense } from "react";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { IMPORT_HEADERS } from "@/src/lib/accounts/parse-rows";
import { AccountImport } from "@/src/components/admin/account-import";
import { TeacherForm } from "@/src/components/admin/teacher-form";
import { TeacherTable } from "@/src/components/admin/teacher-table";

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
// ไม่ส่งเลขบัตรและ hash รหัสผ่านไปที่ client: ส่งแค่ว่าตั้งรหัสผ่านแล้วหรือยัง
async function TeacherList(): Promise<React.JSX.Element> {
  const rows = await prisma.account.findMany({
    where: { role: "teacher" },
    select: {
      id: true, namePrefix: true, firstName: true, lastName: true, fullName: true,
      learningSubjectGroup: true, password: true,
    },
    orderBy: [{ learningSubjectGroup: "asc" }, { firstName: "asc" }, { lastName: "asc" }],
  });
  const teachers = rows.map(({ password, ...t }) => ({ ...t, registered: password !== null }));

  return (
    <div className="bg-white">
      <h2 className="text-ink px-6 pt-6 pb-4 text-lg font-medium">
        ครูทั้งหมด <span className="text-muted text-sm">({teachers.length} คน)</span>
      </h2>
      {teachers.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ยังไม่มีครู เพิ่มได้จากฟอร์มหรือนำเข้าไฟล์ด้านบน</p>
      ) : (
        <TeacherTable teachers={teachers} />
      )}
    </div>
  );
}

export default function Teachers({ user }: { user: User }) {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายชื่อคุณครู</p>
      </header>
      <section className="mt-6">
        <TeacherForm />
      </section>
      <section className="mt-6">
        <AccountImport role="teacher" headers={IMPORT_HEADERS.teacher} />
      </section>
      <section className="mt-6">
        <Suspense fallback={<p className="text-muted text-sm">กำลังโหลดรายชื่อ...</p>}>
          <TeacherList />
        </Suspense>
      </section>
    </main>
  );
}
