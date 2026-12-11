import { Suspense } from "react";
import Link from "next/link";
import type { User } from "@/src/lib/auth/session";
import type { Status } from "@/src/lib/domain";
import { param, type SearchParams } from "@/src/lib/paging";
import { prisma } from "@/src/lib/prisma";
import { ProcessDetail, type ProcessStep } from "@/src/components/student/process-detail";
import { RequestButton } from "@/src/components/student/request-button";
import { BUTTON, STATUS, buttonBase, dateTime } from "@/src/components/student/status";
import { StatusFilter } from "@/src/components/status-filter";
import { Loading, ListSkeleton } from "@/src/components/skeleton";

// ลำดับที่แสดง (และลำดับในตัวกรอง): งานที่นักเรียนต้องทำก่อน (assigned, pending) อยู่บน
// requested ไม่ได้ระบุในลำดับที่ได้รับมา: วางต่อจาก pending เพราะเป็นขั้นถัดไปของมัน
const ORDER: Status[] = ["assigned", "pending", "requested", "submitted", "teacher_approved", "completed"];

// อ่าน DB ตรงๆ ได้: อยู่ใต้ rolePage("student") และกรองด้วย studentCode จาก session เท่านั้น (ไม่รับจาก URL)
async function RecordList({
  studentCode, searchParams,
}: { studentCode: string | null; searchParams: SearchParams }): Promise<React.JSX.Element> {
  const records = studentCode
    ? await prisma.gradeRecord.findMany({
        where: { studentCode },
        select: {
          id: true, subjectCode: true, subjectName: true, credit: true, teachers: true, year: true, semester: true,
          originalGrade: true, newGrade: true, process: true, createdAt: true, requestedAt: true, assignedAt: true,
          submittedAt: true, teacherApprovedAt: true, completedAt: true, assignment: { select: { id: true } },
        },
        orderBy: [{ year: "desc" }, { semester: "desc" }, { subjectCode: "asc" }],
      })
    : [];
  // sort คงลำดับเดิม (ภาคเรียนล่าสุด, รหัสวิชา) ภายในสถานะเดียวกัน
  records.sort((a, b) => ORDER.indexOf(a.process) - ORDER.indexOf(b.process));
  const done = records.filter((r) => r.process === "completed").length;
  // กรองใน JS: รายการของนักเรียนคนเดียวมีไม่กี่แถว และตัวเลขบนหัวข้อยังนับจากทั้งหมด; ค่าที่ไม่รู้จักใน URL = ไม่กรอง
  const status = param(await searchParams, "status");
  const shown = ORDER.includes(status as Status) ? records.filter((r) => r.process === status) : records;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-ink text-lg font-medium">
          รายการผลการเรียนคงค้าง{" "}
          <span className="text-muted text-sm">
            ({records.length} รายการ เสร็จสิ้น {done})
          </span>
        </h2>
        {records.length > 0 && <StatusFilter statuses={ORDER} />}
      </div>
      {shown.length === 0 ? (
        <p className="text-muted mt-4 bg-white p-6 text-sm">
          {records.length === 0 ? "ไม่มีรายการผลการเรียนคงค้าง" : "ไม่มีรายการในสถานะนี้"}
        </p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {shown.map((r) => {
            const s = STATUS[r.process];
            const steps: ProcessStep[] = [
              { label: "นำเข้ารายการ", at: r.createdAt },
              { label: "ยื่นคำร้อง", at: r.requestedAt },
              { label: "มอบหมายงาน", at: r.assignedAt },
              { label: "ส่งงาน", at: r.submittedAt },
              { label: "คุณครูส่งผล", at: r.teacherApprovedAt },
              { label: "ฝ่ายวัดผลตรวจสอบ เสร็จสิ้น", at: r.completedAt },
            ].map((step) => ({ label: step.label, at: step.at ? dateTime.format(step.at) : null }));
            return (
              <li key={r.id} className="grid gap-4 bg-white p-5 desk:grid-cols-[1fr_auto] desk:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-secondary font-mono text-sm">{r.subjectCode}</span>
                    <span className={`px-2 py-0.5 text-xs font-medium ${s.badge}`}>{s.label}</span>
                  </div>
                  <p className="text-ink mt-1 font-medium">{r.subjectName}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-[5rem_5rem_6rem_1fr]">
                    <div>
                      <dt className="text-muted text-xs">ภาคเรียน</dt>
                      <dd className="text-ink">{r.semester}/{r.year}</dd>
                    </div>
                    <div>
                      <dt className="text-muted text-xs">หน่วยกิต</dt>
                      <dd className="text-ink">{r.credit}</dd>
                    </div>
                    <div>
                      <dt className="text-muted text-xs">ผลการเรียน</dt>
                      <dd className="font-medium">
                        <span className="text-red-600">{r.originalGrade}</span>
                        {/* ผลใหม่แสดงเมื่อฝ่ายวัดผลอนุมัติแล้ว (completed): ตอน teacher_approved ยังเปลี่ยนได้ ไม่ให้นักเรียนเห็นก่อน */}
                        {r.process === "completed" && r.newGrade && (
                          <span className="text-status-green"> → {r.newGrade}</span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted text-xs">ครูผู้สอน</dt>
                      <dd className="text-ink">
                        {r.teachers.map((t) => (
                          <p key={t}>{t}</p>
                        ))}
                      </dd>
                    </div>
                  </dl>
                </div>
                {r.process === "completed" ? (
                  <ProcessDetail
                    className={`${buttonBase} ${BUTTON.detail}`}
                    label={s.action}
                    title={`${r.subjectCode} ${r.subjectName}`}
                    grade={r.newGrade ? `${r.originalGrade} → ${r.newGrade}` : r.originalGrade}
                    steps={steps}
                  />
                ) : r.process === "pending" ? (
                  <RequestButton
                    id={r.id}
                    subject={`${r.subjectCode} ${r.subjectName}`}
                    className={`${buttonBase} ${BUTTON.primary}`}
                  />
                ) : r.process === "assigned" && r.assignment ? (
                  <Link href={`/std/assignments/${r.assignment.id}`} className={`${buttonBase} ${BUTTON.detail} block text-center`}>
                    {s.action}
                  </Link>
                ) : (
                  // assigned ที่ยังไม่มีแถวใน grade_assignments (ข้อมูลไม่ครบ) ก็กดไม่ได้เหมือนปุ่มรอ
                  <button type="button" disabled className={`${buttonBase} ${BUTTON.wait}`}>
                    {s.action}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function Dashboard({ user, searchParams }: { user: User; searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">หน้าหลัก</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><ListSkeleton filter /></Loading>}>
          <RecordList studentCode={user.studentCode} searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
