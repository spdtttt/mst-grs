import { Suspense } from "react";
import { MdFileDownload } from "react-icons/md";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { BUTTON, buttonBase, dateTime } from "@/src/components/student/status";
import { Loading, ExportSkeleton } from "@/src/components/skeleton";

// อ่าน DB ตรงๆ ได้: อยู่ใต้ rolePage("teacher") และกรองด้วย id ของบัญชีใน session เท่านั้น (ไม่รับจาก URL)
// เงื่อนไขและลำดับเดียวกับไฟล์ที่ดาวน์โหลด (src/app/api/teacher-export/route.ts): ตารางนี้คือตัวอย่างของไฟล์
async function CompletedList({ accountId }: { accountId: string }): Promise<React.JSX.Element> {
  const records = await prisma.gradeRecord.findMany({
    where: { teacherIds: { has: accountId }, process: "completed" },
    select: {
      id: true, subjectCode: true, subjectName: true, classroom: true, studentCode: true, studentName: true,
      rollNumber: true, year: true, semester: true, originalGrade: true, newGrade: true, completedAt: true,
    },
    orderBy: [{ year: "desc" }, { semester: "desc" }, { subjectCode: "asc" }, { classroom: "asc" }, { rollNumber: "asc" }],
  });

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-5">
        <div>
          <h2 id="completed-records" className="text-ink font-medium">
            รายการที่แก้ไขเสร็จสิ้นแล้ว <span className="text-muted text-sm">({records.length} รายการ)</span>
          </h2>
          <p className="text-muted mt-1 text-xs">ไฟล์ .xlsx คอลัมน์เดียวกับไฟล์นำเข้า พร้อมผลการเรียนหลังแก้และวันที่ของแต่ละขั้น</p>
        </div>
        {records.length > 0 ? (
          // <a> ธรรมดา (ไม่ใช่ next/link): เป็นไฟล์ ไม่ใช่หน้า ไม่ต้อง prefetch
          // ไม่ใส่ download: ไฟล์ได้จาก Content-Disposition อยู่แล้ว ถ้า session หมดหรือระบบปิด (401/403) เบราว์เซอร์จะแสดงข้อความแทนการบันทึกไฟล์ข้อความชื่อ .xlsx
          <a
            href="/api/teacher-export"
            className={`${buttonBase} ${BUTTON.primary} inline-flex items-center justify-center gap-2`}
          >
            <MdFileDownload className="size-4" /> ดาวน์โหลด .xlsx
          </a>
        ) : (
          <button type="button" disabled className={`${buttonBase} ${BUTTON.wait}`}>
            ยังไม่มีรายการ
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <p className="text-muted bg-white p-6 text-sm">ยังไม่มีรายการที่ฝ่ายวัดผลอนุมัติเสร็จสิ้น</p>
      ) : (
        <div className="overflow-x-auto bg-white p-5">
          <table aria-labelledby="completed-records" className="w-full min-w-2xl text-sm">
            <thead>
              <tr className="text-muted border-line border-b text-left text-xs whitespace-nowrap">
                <th scope="col" className="py-2 pr-3 font-normal">รายวิชา</th>
                <th scope="col" className="py-2 pr-3 font-normal">นักเรียน</th>
                <th scope="col" className="py-2 pr-3 font-normal">ห้อง / เลขที่</th>
                <th scope="col" className="py-2 pr-3 font-normal">ภาคเรียน</th>
                <th scope="col" className="py-2 pr-3 font-normal">ผลการเรียน</th>
                <th scope="col" className="py-2 font-normal">เสร็จสิ้นเมื่อ</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id} className="border-line text-ink border-b last:border-b-0">
                  <td className="py-3 pr-3">
                    <span className="text-secondary font-mono">{r.subjectCode}</span> {r.subjectName}
                  </td>
                  <td className="py-3 pr-3">
                    <span className="text-secondary font-mono">{r.studentCode}</span> {r.studentName}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    {r.classroom} / {r.rollNumber}
                  </td>
                  <td className="py-3 pr-3">
                    {r.semester}/{r.year}
                  </td>
                  <td className="py-3 pr-3 font-medium whitespace-nowrap">
                    <span className="text-red-600">{r.originalGrade}</span>
                    <span className="text-status-green"> → {r.newGrade ?? "-"}</span>
                  </td>
                  <td className="text-secondary py-3 whitespace-nowrap">{r.completedAt ? dateTime.format(r.completedAt) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function Export({ user }: { user: User }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">ส่งออกไฟล์ผล</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><ExportSkeleton /></Loading>}>
          <CompletedList accountId={user.id} />
        </Suspense>
      </section>
    </main>
  );
}
