import { Suspense } from "react";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { GRADE_HEADERS } from "@/src/lib/grade-records";
import { AccountImport } from "@/src/components/admin/account-import";
import { GradeRecordTable } from "@/src/components/admin/grade-record-table";

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
// โหลดทุกรายการครั้งเดียว ตัวกรองและค้นหาทำฝั่ง client เหมือนหน้ารายชื่อนักเรียน
async function GradeRecordList(): Promise<React.JSX.Element> {
  const records = await prisma.gradeRecord.findMany({
    select: {
      id: true, subjectCode: true, subjectName: true, credit: true, classroom: true, teachers: true,
      studentCode: true, studentName: true, rollNumber: true, year: true, semester: true, originalGrade: true,
      process: true,
    },
    orderBy: [{ year: "desc" }, { semester: "desc" }, { subjectCode: "asc" }, { studentCode: "asc" }],
  });

  return (
    <div className="bg-white">
      <h2 className="text-ink px-6 pt-6 pb-4 text-lg font-medium">
        รายการผลการเรียนคงค้างทั้งหมด <span className="text-muted text-sm">({records.length} รายการ)</span>
      </h2>
      {records.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ยังไม่มีรายการ นำเข้าไฟล์ได้จากด้านบน</p>
      ) : (
        <GradeRecordTable records={records} />
      )}
    </div>
  );
}

export default function Import({ user }: { user: User }) {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">นำเข้าไฟล์ผลการเรียนคงค้าง</p>
      </header>
      <section className="mt-6">
        <AccountImport role="grade" headers={GRADE_HEADERS} />
      </section>
      <section className="mt-6">
        <Suspense fallback={<p className="text-muted text-sm">กำลังโหลดรายการ...</p>}>
          <GradeRecordList />
        </Suspense>
      </section>
    </main>
  );
}
