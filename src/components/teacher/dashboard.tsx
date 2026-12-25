import { Suspense } from "react";
import Link from "next/link";
import type { Status } from "@/src/lib/domain";
import { filterQuery, type SearchParams } from "@/src/lib/paging";
import { TEACHER_STATUS_ORDER, getTeacherOpenRecords } from "@/src/lib/grade-records";
import { BUTTON, STATUS, buttonBase } from "@/src/components/student/status";
import { StatusFilter } from "@/src/components/status-filter";
import { Pagination } from "@/src/components/admin/url-filters";
import { RecordFilters } from "@/src/components/acdm/record-filters";
import { ReceiveButton, SubmitGradeButton } from "@/src/components/teacher/record-actions";
import { Loading, ListSkeleton } from "@/src/components/skeleton";

// ปุ่มของครูแต่ละสถานะ: wait = ปุ่มที่กดไม่ได้ (รอคนอื่นทำขั้นถัดไป)
// do: assign = ลิงก์ไปหน้ามอบหมายงาน /teacher/assign/[id], receive = ยืนยันรับงาน (Swal), grade = popup ส่งผล
// edit = popup เดียวกับส่งผลแต่แก้ผลที่ส่งไปแล้ว ได้จนกว่าฝ่ายวัดผลจะอนุมัติ
const ACTIONS: Partial<Record<Status, { label: string; kind: keyof typeof BUTTON; do?: "assign" | "receive" | "grade" | "edit" }[]>> = {
  requested: [{ label: "มอบหมายงาน", kind: "primary", do: "assign" }],
  assigned: [
    { label: "ยืนยันรับงาน", kind: "primary", do: "receive" },
    { label: "แก้ไขงาน", kind: "detail", do: "assign" },
  ],
  submitted: [
    { label: "ส่งผล", kind: "primary", do: "grade" },
    { label: "มอบหมายงานเพิ่ม", kind: "detail", do: "assign" },
  ],
  teacher_approved: [
    { label: "แก้ไขผล", kind: "detail", do: "edit" },
    { label: "รอฝ่ายวัดผล", kind: "wait" },
  ],
  pending: [{ label: "รอยื่นคำร้อง", kind: "wait" }],
};

// query, ตัวกรอง, ลำดับ และเช็คสิทธิ์/เจ้าของอยู่ใน getTeacherOpenRecords (grade-records.ts)
// all, todo นับจากทั้งหมดของครู ไม่ขึ้นกับตัวกรอง; total = จำนวนหลังกรอง
async function RecordList({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
  const { records, all, todo, total, page, pages } = await getTeacherOpenRecords(searchParams);
  const query = filterQuery(await searchParams);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-ink text-lg font-medium">
          รายการผลการเรียนคงค้าง{" "}
          <span className="text-muted text-sm">
            ({all} รายการ รอดำเนินการ {todo})
          </span>
        </h2>
        {all > 0 && <StatusFilter statuses={TEACHER_STATUS_ORDER} />}
      </div>
      {all > 0 && (
        <div className="mt-4 bg-white pt-4">
          <RecordFilters searchLabel="ค้นหาวิชาหรือนักเรียน" />
        </div>
      )}
      {records.length === 0 ? (
        <p className="text-muted mt-4 bg-white p-6 text-sm">{all === 0 ? "ไม่มีรายการผลการเรียนคงค้าง" : "ไม่พบรายการ"}</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {records.map((r) => {
            const s = STATUS[r.process];
            return (
              <li key={r.id} className="grid gap-4 bg-white p-5 desk:grid-cols-[1fr_auto] desk:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-secondary font-mono text-sm">{r.subjectCode}</span>
                    <span className={`px-2 py-0.5 text-xs font-medium ${s.badge}`}>{s.label}</span>
                  </div>
                  <p className="text-ink mt-1 font-medium">{r.subjectName}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-[1fr_5rem_5rem_5rem]">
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
                        <span className="font-medium text-red-600">{r.originalGrade}</span>
                        {r.newGrade && <> → <span className="font-medium">{r.newGrade}</span></>}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="grid gap-2">
                  {ACTIONS[r.process]?.map((a) =>
                    a.do === "assign" ? (
                      <Link
                        key={a.label}
                        href={`/teacher/assign/${r.id}${query}`}
                        aria-label={`${a.label} ${r.subjectCode} ${r.studentName}`}
                        className={`${buttonBase} ${BUTTON[a.kind]} block text-center`}
                      >
                        {a.label}
                      </Link>
                    ) : a.do === "receive" ? (
                      <ReceiveButton
                        key={a.label}
                        id={r.id}
                        subject={`${r.subjectCode} ${r.subjectName} ของ ${r.studentName}`}
                        className={`${buttonBase} ${BUTTON[a.kind]}`}
                      />
                    ) : a.do === "grade" || a.do === "edit" ? (
                      <SubmitGradeButton
                        key={a.label}
                        id={r.id}
                        subject={`${r.subjectCode} ${r.subjectName}`}
                        student={`${r.studentCode} ${r.studentName}`}
                        originalGrade={r.originalGrade}
                        currentGrade={a.do === "edit" ? (r.newGrade ?? "") : undefined}
                        className={`${buttonBase} ${BUTTON[a.kind]}`}
                      />
                    ) : (
                      <button
                        key={a.label}
                        type="button"
                        disabled={a.kind === "wait"}
                        className={`${buttonBase} ${BUTTON[a.kind]}`}
                      >
                        {a.label}
                      </button>
                    ),
                  )}
                </div>
              </li>
            );
          })}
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

export function Dashboard({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">หน้าหลัก</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><ListSkeleton filter filters /></Loading>}>
          <RecordList searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
