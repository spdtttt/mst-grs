import { Suspense } from "react";
import type { SearchParams } from "@/src/lib/paging";
import { getOpenGradeRecords } from "@/src/lib/grade-records";
import { STATUS } from "@/src/components/student/status";
import { Pagination } from "@/src/components/admin/url-filters";
import { RecordFilters } from "@/src/components/acdm/record-filters";
import { Loading, TableSkeleton } from "@/src/components/skeleton";

const cellClass = "px-4 py-3";

// แสดงอย่างเดียว ไม่มีปุ่มดำเนินการ: query, ตัวกรอง และเช็คสิทธิ์อยู่ใน getOpenGradeRecords (grade-records.ts)
async function RecordTable({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
  const { records, total, page, pages } = await getOpenGradeRecords(searchParams);

  return (
    <div className="bg-white">
      <h2 className="text-ink px-6 pt-6 pb-4 text-lg font-medium">
        รายการที่ยังไม่เสร็จสิ้น <span className="text-muted text-sm">({total} รายการ)</span>
      </h2>
      <RecordFilters />
      {records.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ไม่พบรายการ</p>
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
                <th scope="col" className={`${cellClass} font-medium`}>สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-line text-ink divide-y">
              {records.map((r) => (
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
                  <td className={`${cellClass} font-medium text-red-600`}>{r.originalGrade}</td>
                  <td className={cellClass}>
                    <span className={`px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS[r.process].badge}`}>
                      {STATUS[r.process].label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 0 && <Pagination page={page} pages={pages} total={total} unit="รายการ" />}
    </div>
  );
}

export function Records({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายการคงค้างในระบบ</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><TableSkeleton /></Loading>}>
          <RecordTable searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
