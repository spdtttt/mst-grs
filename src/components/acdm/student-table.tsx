import { Suspense } from "react";
import { param, type SearchParams } from "@/src/lib/paging";
import { getStudentSummaries } from "@/src/lib/student-progress";
import { BUTTON } from "@/src/components/student/status";
import { Pagination } from "@/src/components/admin/url-filters";
import { RecordFilters } from "@/src/components/acdm/record-filters";
import { StudentSubjects } from "@/src/components/acdm/student-subjects";
import { Loading, TableSkeleton } from "@/src/components/skeleton";

const cellClass = "px-4 py-3";
// ปุ่มขอบสีเดียวกับปุ่ม "ดูรายละเอียด" หน้าอื่น (BUTTON.detail) แต่เล็กพอให้อยู่ในแถวตาราง
const detailButton =
  `${BUTTON.detail} px-3 py-1.5 text-sm font-medium whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`;

// query, ตัวกรอง และเช็คสิทธิ์อยู่ใน getStudentSummaries (student-progress.ts)
async function StudentRows({
  searchParams, done, title,
}: { searchParams: SearchParams; done: boolean; title: string }): Promise<React.JSX.Element> {
  const [{ students, total, page, pages }, sp] = await Promise.all([getStudentSummaries(searchParams, done), searchParams]);
  const filtered = ["grade", "room", "q"].some((k) => param(sp, k));

  return (
    <div className="bg-white">
      <div className="px-6 pt-6 pb-4">
        <h2 className="text-ink text-lg font-medium">
          {title} <span className="text-muted text-sm">({total} คน)</span>
        </h2>
        {/* รายการ completed ถูกย้ายขึ้น Google Drive แล้วลบหลังปิดระบบ (grade-archive.ts): ตัวเลขผ่านแล้วนับได้เฉพาะรอบนี้ */}
        <p className="text-muted mt-1 text-xs">นับเฉพาะรายการของรอบที่เปิดระบบอยู่ รายการที่ผ่านแล้วจะถูกย้ายไปเก็บถาวรหลังปิดระบบ</p>
      </div>
      <RecordFilters searchLabel="ค้นหาชื่อหรือรหัสนักเรียน" />
      {students.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">
          {filtered ? "ไม่พบนักเรียนที่ตรงกับตัวกรอง" : done ? "ยังไม่มีนักเรียนที่แก้ครบทุกวิชา" : "ไม่มีนักเรียนที่ยังแก้ไม่ครบ"}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-line text-secondary border-b">
              <tr>
                <th scope="col" className={`${cellClass} font-medium whitespace-nowrap`}>ชั้น/ห้อง</th>
                <th scope="col" className={`${cellClass} font-medium`}>เลขที่</th>
                <th scope="col" className={`${cellClass} font-medium`}>นักเรียน</th>
                <th scope="col" className={`${cellClass} text-right font-medium whitespace-nowrap`}>ผ่านแล้ว</th>
                {/* หน้านักเรียนที่แก้ครบแล้ว ยังไม่ผ่านเป็น 0 ทุกแถว: ไม่ต้องแสดงคอลัมน์ */}
                {!done && <th scope="col" className={`${cellClass} text-right font-medium whitespace-nowrap`}>ยังไม่ผ่าน</th>}
                <th scope="col" className={`${cellClass} text-right font-medium`}>
                  <span className="sr-only">ดูรายละเอียด</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-line text-ink divide-y">
              {students.map((s) => (
                <tr key={s.studentCode}>
                  <td className={`${cellClass} whitespace-nowrap`}>ม.{s.classroom}</td>
                  <td className={cellClass}>{s.rollNumber}</td>
                  <td className={cellClass}>
                    <p>{s.studentName}</p>
                    <p className="text-secondary font-mono text-xs">{s.studentCode}</p>
                  </td>
                  <td className={`${cellClass} text-status-green text-right whitespace-nowrap tabular-nums`}>{s.passed} วิชา</td>
                  {!done && (
                    <td className={`${cellClass} text-right whitespace-nowrap tabular-nums text-red-600`}>{s.pending} วิชา</td>
                  )}
                  <td className={`${cellClass} text-right`}>
                    <StudentSubjects
                      student={`${s.studentCode} ${s.studentName} ม.${s.classroom} เลขที่ ${s.rollNumber}`}
                      subjects={s.subjects}
                      className={detailButton}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 0 && <Pagination page={page} pages={pages} total={total} unit="คน" />}
    </div>
  );
}

// ตารางรายชื่อนักเรียนของหน้า incompleted-students (done = false) และ completed-students (done = true)
// ใช้ร่วมกับหน้าของผู้บริหาร (/manager/...) ซึ่งเห็นข้อมูลเดียวกันแบบอ่านอย่างเดียว
export function StudentProgressPage({
  heading, title, done, searchParams,
}: { heading: string; title: string; done: boolean; searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">{heading}</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><TableSkeleton /></Loading>}>
          <StudentRows searchParams={searchParams} done={done} title={title} />
        </Suspense>
      </section>
    </main>
  );
}
