import { Suspense } from "react";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { IMPORT_HEADERS } from "@/src/lib/accounts/parse-rows";
import { StudentForm } from "@/src/components/admin/student-form";
import { AccountImport } from "@/src/components/admin/account-import";
import { ClearStudentsButton, StudentTable } from "@/src/components/admin/student-table";

// "6/10" -> [6, 10]: เรียงเป็นตัวเลข เพราะ string "1/10" มาก่อน "1/2"
function classroomKey(classroom: string | null): number[] {
  return (classroom ?? "").split("/").map((n) => Number(n) || 0);
}

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
// โหลดทุกคนครั้งเดียว ตัวกรองชั้น/ห้อง/ค้นหาทำฝั่ง client (ไม่ส่งเลขบัตรไปด้วย)
async function StudentList(): Promise<React.JSX.Element> {
  const students = await prisma.account.findMany({
    where: { role: "student" },
    select: {
      id: true, namePrefix: true, firstName: true, lastName: true, fullName: true,
      studentCode: true, classroom: true, rollNumber: true,
    },
  });
  students.sort((a, b) => {
    const [ag = 0, ar = 0] = classroomKey(a.classroom);
    const [bg = 0, br = 0] = classroomKey(b.classroom);
    return ag - bg || ar - br || (a.rollNumber ?? 0) - (b.rollNumber ?? 0);
  });

  return (
    <div className="bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6 pb-4">
        <h2 className="text-ink text-lg font-medium">
          นักเรียนทั้งหมด <span className="text-muted text-sm">({students.length} คน)</span>
        </h2>
        {students.length > 0 && <ClearStudentsButton count={students.length} />}
      </div>
      {students.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ยังไม่มีนักเรียน เพิ่มได้จากฟอร์มหรือนำเข้าไฟล์ด้านบน</p>
      ) : (
        <StudentTable students={students} />
      )}
    </div>
  );
}

export default function Students({ user }: { user: User }) {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายชื่อนักเรียน</p>
      </header>
      <section className="mt-6">
        <StudentForm />
      </section>
      <section className="mt-6">
        <AccountImport role="student" headers={IMPORT_HEADERS.student} />
      </section>
      <section className="mt-6">
        <Suspense fallback={<p className="text-muted text-sm">กำลังโหลดรายชื่อ...</p>}>
          <StudentList />
        </Suspense>
      </section>
    </main>
  );
}
