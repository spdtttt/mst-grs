import { Suspense } from "react";
import { MdFileDownload } from "react-icons/md";
import type { SearchParams } from "@/src/lib/paging";
import { getTeacherCompletedRecords } from "@/src/lib/grade-records";
import { Pagination } from "@/src/components/admin/url-filters";
import { RecordFilters } from "@/src/components/acdm/record-filters";
import { BUTTON, buttonBase, dateTime } from "@/src/components/student/status";
import { Loading, ExportSkeleton } from "@/src/components/skeleton";

// query, ตัวกรอง และเช็คสิทธิ์/เจ้าของอยู่ใน getTeacherCompletedRecords (grade-records.ts)
// เงื่อนไขและลำดับเดียวกับไฟล์ที่ดาวน์โหลด (src/app/api/teacher-export/route.ts): ตารางนี้คือตัวอย่างของไฟล์
// แต่ตัวกรองมีผลกับตารางเท่านั้น ปุ่มดาวน์โหลดและไฟล์ใช้รายการทั้งหมด (all)
async function CompletedList({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
  const { records, all, total, page, pages } = await getTeacherCompletedRecords(searchParams);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-5">
        <div>
          <h2 id="completed-records" className="text-ink font-medium">
            รายการที่แก้ไขเสร็จสิ้นแล้ว <span className="text-muted text-sm">({all} รายการ)</span>
          </h2>
          <p className="text-muted mt-1 text-xs">ไฟล์ .xlsx คอลัมน์เดียวกับไฟล์นำเข้า พร้อมผลการเรียนหลังแก้และวันที่ของแต่ละขั้น</p>
          <p className="text-muted mt-1 text-xs">ไฟล์มีครบทุกรายการ ไม่ขึ้นกับตัวกรอง</p>
        </div>
        {all > 0 ? (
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

      {all === 0 ? (
        <p className="text-muted bg-white p-6 text-sm">ยังไม่มีรายการที่ฝ่ายวัดผลอนุมัติเสร็จสิ้น</p>
      ) : (
        <div className="bg-white pt-5">
          <RecordFilters searchLabel="ค้นหาวิชาหรือนักเรียน" />
          {records.length === 0 ? (
            <p className="text-muted px-6 pb-6 text-sm">ไม่พบรายการ</p>
          ) : (
            <div className="overflow-x-auto px-6 pb-2">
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
          {total > 0 && <Pagination page={page} pages={pages} total={total} unit="รายการ" />}
        </div>
      )}
    </div>
  );
}

export function Export({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">ส่งออกไฟล์ผล</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><ExportSkeleton /></Loading>}>
          <CompletedList searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
