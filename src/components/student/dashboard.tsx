import { Suspense } from "react";
import type { User } from "@/src/lib/auth/session";
import type { Status } from "@/src/lib/domain";
import { prisma } from "@/src/lib/prisma";
import { ProcessDetail, type ProcessStep } from "@/src/components/student/process-detail";

// ป้ายสถานะและปุ่มของแต่ละขั้น: wait = ปุ่มที่กดไม่ได้ (รอคนอื่นทำขั้นถัดไป)
// shortcut: ปุ่ม "ยื่นคำร้อง" และ "รายละเอียด" ยังไม่ทำอะไร (ยังไม่เชื่อมหลังบ้าน) ต่อเมื่อมี Server Action ของนักเรียน
const STATUS: Record<Status, { label: string; badge: string; action: string; kind: "primary" | "detail" | "wait" }> = {
  pending: { label: "ยังไม่ยื่นคำร้อง", badge: "bg-gray-100 text-secondary", action: "ยื่นคำร้อง", kind: "primary" },
  requested: { label: "ยื่นคำร้องแล้ว", badge: "bg-warning-soft text-status-amber", action: "รอมอบหมายงาน", kind: "wait" },
  assigned: { label: "มอบหมายงานแล้ว", badge: "bg-info-soft text-status-blue", action: "ดูรายละเอียด", kind: "detail" },
  submitted: { label: "ส่งงานแล้ว", badge: "bg-info-soft text-status-blue", action: "รอคุณครูส่งผล", kind: "wait" },
  teacher_approved: { label: "คุณครูส่งผลแล้ว", badge: "bg-warning-soft text-status-amber", action: "รอฝ่ายวัดผล", kind: "wait" },
  completed: { label: "เสร็จสิ้น", badge: "bg-success-soft text-status-green", action: "ดูรายละเอียด", kind: "detail" },
};

const BUTTON: Record<"primary" | "detail" | "wait", string> = {
  primary: "bg-brand text-white hover:bg-brand-hover cursor-pointer",
  detail: "border border-brand text-brand hover:bg-brand-soft cursor-pointer",
  wait: "bg-gray-100 text-muted cursor-not-allowed",
};
const buttonBase =
  "w-full px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand desk:w-40";

const dateTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

// อ่าน DB ตรงๆ ได้: อยู่ใต้ rolePage("student") และกรองด้วย studentCode จาก session เท่านั้น (ไม่รับจาก URL)
async function RecordList({ studentCode }: { studentCode: string | null }): Promise<React.JSX.Element> {
  const records = studentCode
    ? await prisma.gradeRecord.findMany({
        where: { studentCode },
        select: {
          id: true, subjectCode: true, subjectName: true, credit: true, teachers: true, year: true, semester: true,
          originalGrade: true, newGrade: true, process: true, createdAt: true, requestedAt: true, assignedAt: true,
          submittedAt: true, teacherApprovedAt: true, completedAt: true,
        },
        orderBy: [{ year: "desc" }, { semester: "desc" }, { subjectCode: "asc" }],
      })
    : [];
  const done = records.filter((r) => r.process === "completed").length;

  return (
    <div>
      <h2 className="text-ink text-lg font-medium">
        รายการผลการเรียนคงค้าง{" "}
        <span className="text-muted text-sm">
          ({records.length} รายการ เสร็จสิ้น {done})
        </span>
      </h2>
      {records.length === 0 ? (
        <p className="text-muted mt-4 bg-white p-6 text-sm">ไม่มีรายการผลการเรียนคงค้าง</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {records.map((r) => {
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
                        {r.newGrade && <span className="text-status-green"> → {r.newGrade}</span>}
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
                ) : (
                  <button type="button" disabled={s.kind === "wait"} className={`${buttonBase} ${BUTTON[s.kind]}`}>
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

export default function Dashboard({ user }: { user: User }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">หน้าหลัก</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<p className="text-muted text-sm">กำลังโหลดรายการ...</p>}>
          <RecordList studentCode={user.studentCode} />
        </Suspense>
      </section>
    </main>
  );
}
