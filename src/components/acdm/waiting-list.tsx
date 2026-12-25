import { Suspense } from "react";
import type { SearchParams } from "@/src/lib/paging";
import { getWaitingApprovalRecords } from "@/src/lib/grade-records";
import { Pagination } from "@/src/components/admin/url-filters";
import { RecordFilters } from "@/src/components/acdm/record-filters";
import { BUTTON, STATUS, buttonBase, dateTime } from "@/src/components/student/status";
import { Loading, ListSkeleton } from "@/src/components/skeleton";
import { ApproveButton } from "@/src/components/acdm/approve-button";

// ฝ่ายวัดผลเห็นรายการที่ครูส่งผลแล้วของทุกวิชา (ไม่กรองตามเจ้าของ): query และเช็คสิทธิ์อยู่ใน grade-records.ts
async function ApprovalList({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
  const { records, all, total, page, pages } = await getWaitingApprovalRecords(searchParams);
  const s = STATUS.teacher_approved;

  return (
    <div>
      <h2 className="text-ink text-lg font-medium">
        รายการที่รออนุมัติ <span className="text-muted text-sm">({all} รายการ)</span>
      </h2>
      {all > 0 && (
        <div className="mt-4 bg-white pt-4">
          <RecordFilters />
        </div>
      )}
      {records.length === 0 ? (
        <p className="text-muted mt-4 bg-white p-6 text-sm">{all === 0 ? "ไม่มีรายการที่รออนุมัติ" : "ไม่พบรายการ"}</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {records.map((r) => (
            <li key={r.id} className="grid gap-4 bg-white p-5 desk:grid-cols-[1fr_auto] desk:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-secondary font-mono text-sm">{r.subjectCode}</span>
                  <span className={`px-2 py-0.5 text-xs font-medium ${s.badge}`}>{s.label}</span>
                </div>
                <p className="text-ink mt-1 font-medium">{r.subjectName}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-[1fr_5rem_5rem_6rem]">
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-muted text-xs">นักเรียน</dt>
                    <dd className="text-ink">
                      <span className="text-secondary font-mono">{r.studentCode}</span> {r.studentName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted text-xs">ห้อง / เลขที่</dt>
                    <dd className="text-ink">
                      {r.classroom} / {r.rollNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted text-xs">ภาคเรียน</dt>
                    <dd className="text-ink">
                      {r.semester}/{r.year}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted text-xs">ผลการเรียน</dt>
                    <dd className="text-ink">
                      <span className="text-red-600">{r.originalGrade}</span> → <span className="font-medium">{r.newGrade ?? "-"}</span>
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-muted text-xs">ครูผู้สอน</dt>
                    <dd className="text-ink">{r.teachers.join(", ")}</dd>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-muted text-xs">ส่งผลเมื่อ</dt>
                    <dd className="text-ink">{r.teacherApprovedAt ? dateTime.format(r.teacherApprovedAt) : "-"}</dd>
                  </div>
                </dl>
              </div>
              <ApproveButton
                id={r.id}
                grade={r.newGrade ?? ""}
                subject={`${r.subjectCode} ${r.subjectName} ของ ${r.studentName} (${r.originalGrade} → ${r.newGrade ?? "-"})`}
                className={`${buttonBase} ${BUTTON.primary}`}
              />
            </li>
          ))}
        </ul>
      )}
      {total > 0 && (
        <div className="mt-3 bg-white">
          <Pagination page={page} pages={pages} total={total} unit="รายการ" />
        </div>
      )}
    </div>
  );
}

export function WaitingList({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายการรออนุมัติ</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><ListSkeleton filters /></Loading>}>
          <ApprovalList searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
