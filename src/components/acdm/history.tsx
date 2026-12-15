import { Suspense } from "react";
import type { SearchParams } from "@/src/lib/paging";
import { getCompletedGradeRecords } from "@/src/lib/grade-records";
import { BUTTON, dateTime } from "@/src/components/student/status";
import { ProcessDetail, type ProcessStep } from "@/src/components/student/process-detail";
import { Pagination } from "@/src/components/admin/url-filters";
import { RecordFilters } from "@/src/components/acdm/record-filters";
import { Loading, TableSkeleton } from "@/src/components/skeleton";

const cellClass = "px-4 py-3";
// ปุ่มขอบสีเดียวกับปุ่ม "ดูรายละเอียด" หน้าอื่น (BUTTON.detail) แต่เล็กพอให้อยู่ในแถวตาราง
const detailButton =
  `${BUTTON.detail} px-3 py-1.5 text-sm font-medium whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`;

// query, ตัวกรอง และเช็คสิทธิ์อยู่ใน getCompletedGradeRecords (grade-records.ts)
// เวลาจัดรูปแบบฝั่ง server (เวลาไทย) ก่อนส่งให้ popup ดูรายละเอียดซึ่งเป็น client component
async function HistoryTable({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
  const { records, total, page, pages } = await getCompletedGradeRecords(searchParams);

  return (
    <div className="bg-white">
      <h2 className="text-ink px-6 pt-6 pb-4 text-lg font-medium">
        รายการที่อนุมัติแล้ว <span className="text-muted text-sm">({total} รายการ)</span>
      </h2>
      <RecordFilters />
      {records.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ไม่พบรายการที่ตรงกับตัวกรอง</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-line text-secondary border-b">
              <tr>
                <th scope="col" className={`${cellClass} font-medium`}>นักเรียน</th>
                <th scope="col" className={`${cellClass} font-medium`}>วิชา</th>
                <th scope="col" className={`${cellClass} font-medium`}>ครูผู้สอน</th>
                <th scope="col" className={`${cellClass} font-medium`}>ภาคเรียน</th>
                <th scope="col" className={`${cellClass} font-medium`}>ผล</th>
                <th scope="col" className={`${cellClass} font-medium`}>อนุมัติเมื่อ</th>
                <th scope="col" className={`${cellClass} text-right font-medium`}>
                  <span className="sr-only">ดูรายละเอียด</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-line text-ink divide-y">
              {records.map((r) => {
                const grade = `${r.originalGrade} → ${r.newGrade ?? "-"}`;
                const steps: ProcessStep[] = [
                  { label: "นำเข้ารายการ", at: r.createdAt },
                  { label: "ยื่นคำร้อง", at: r.requestedAt },
                  { label: "มอบหมายงาน", at: r.assignedAt },
                  { label: "ส่งงาน", at: r.submittedAt },
                  { label: "คุณครูส่งผล", at: r.teacherApprovedAt },
                  { label: "ฝ่ายวัดผลตรวจสอบ เสร็จสิ้น", at: r.completedAt },
                ].map((step) => ({ label: step.label, at: step.at ? dateTime.format(step.at) : null }));
                return (
                  <tr key={r.id} className="align-top">
                    <td className={cellClass}>
                      <p>{r.studentName}</p>
                      <p className="text-secondary text-xs">
                        <span className="font-mono">{r.studentCode}</span> ม.{r.classroom} เลขที่ {r.rollNumber}
                      </p>
                    </td>
                    <td className={cellClass}>
                      <p className="font-mono">{r.subjectCode}</p>
                      <p className="text-secondary text-xs">{r.subjectName}</p>
                    </td>
                    <td className={`${cellClass} text-xs`}>
                      {r.teachers.map((t) => (
                        <p key={t}>{t}</p>
                      ))}
                    </td>
                    <td className={`${cellClass} whitespace-nowrap`}>
                      {r.semester}/{r.year}
                    </td>
                    <td className={`${cellClass} whitespace-nowrap`}>
                      <span className="text-red-600">{r.originalGrade}</span> →{" "}
                      <span className="font-medium">{r.newGrade ?? "-"}</span>
                    </td>
                    <td className={`${cellClass} text-xs whitespace-nowrap`}>
                      {r.completedAt ? dateTime.format(r.completedAt) : "-"}
                    </td>
                    <td className={`${cellClass} text-right`}>
                      <ProcessDetail
                        className={detailButton}
                        label="ดูรายละเอียด"
                        ariaLabel={`ดูรายละเอียด ${r.subjectCode} ${r.studentCode} ${r.studentName}`}
                        title={`${r.subjectCode} ${r.subjectName}`}
                        student={`${r.studentCode} ${r.studentName} ม.${r.classroom} เลขที่ ${r.rollNumber}`}
                        grade={grade}
                        steps={steps}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {total > 0 && <Pagination page={page} pages={pages} total={total} unit="รายการ" />}
    </div>
  );
}

export function History({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">ประวัติการอนุมัติผลการเรียน</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><TableSkeleton /></Loading>}>
          <HistoryTable searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
