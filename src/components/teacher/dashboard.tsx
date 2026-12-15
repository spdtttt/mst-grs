import { Suspense } from "react";
import Link from "next/link";
import type { User } from "@/src/lib/auth/session";
import type { Status } from "@/src/lib/domain";
import { prisma } from "@/src/lib/prisma";
import { param, type SearchParams } from "@/src/lib/paging";
import { BUTTON, STATUS, buttonBase } from "@/src/components/student/status";
import { StatusFilter } from "@/src/components/status-filter";
import { ReceiveButton, SubmitGradeButton } from "@/src/components/teacher/record-actions";
import { Loading, ListSkeleton } from "@/src/components/skeleton";

// ลำดับที่แสดง: งานที่ครูต้องทำก่อน (requested, submitted) อยู่บน, completed ไม่แสดงเพราะไม่คงค้างแล้ว
const ORDER: Status[] = ["requested", "submitted", "assigned", "teacher_approved", "pending"];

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

// อ่าน DB ตรงๆ ได้: อยู่ใต้ rolePage("teacher") และกรองด้วย id ของบัญชีใน session เท่านั้น (ไม่รับจาก URL)
// teacher_ids ระบุตัวครูตอนนำเข้าแล้ว: ครูชื่อ-นามสกุลซ้ำกันไม่เห็นรายการของกันและกัน
async function RecordList({ accountId, searchParams }: { accountId: string; searchParams: SearchParams }): Promise<React.JSX.Element> {
  const records = await prisma.gradeRecord.findMany({
    where: { teacherIds: { has: accountId }, process: { in: ORDER } },
    select: {
      id: true, subjectCode: true, subjectName: true, classroom: true, studentCode: true, studentName: true,
      rollNumber: true, year: true, semester: true, originalGrade: true, newGrade: true, process: true,
    },
    orderBy: [{ year: "desc" }, { semester: "desc" }, { subjectCode: "asc" }, { classroom: "asc" }, { rollNumber: "asc" }],
  });
  // เรียงตาม ORDER ใน JS: enum ใน Postgres เรียงตามลำดับที่ประกาศ ซึ่งไม่ตรงกับที่ต้องการ (sort คงลำดับเดิมภายในสถานะเดียวกัน)
  records.sort((a, b) => ORDER.indexOf(a.process) - ORDER.indexOf(b.process));
  const todo = records.filter((r) => r.process === "requested" || r.process === "submitted").length;
  // กรองใน JS ให้ตัวเลขบนหัวข้อยังนับจากทั้งหมด; ค่าที่ไม่รู้จักใน URL (รวม completed) = ไม่กรอง
  const status = param(await searchParams, "status");
  const shown = ORDER.includes(status as Status) ? records.filter((r) => r.process === status) : records;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-ink text-lg font-medium">
          รายการผลการเรียนคงค้าง{" "}
          <span className="text-muted text-sm">
            ({records.length} รายการ รอดำเนินการ {todo})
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
                        href={`/teacher/assign/${r.id}`}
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
    </div>
  );
}

export function Dashboard({ user, searchParams }: { user: User; searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">หน้าหลัก</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><ListSkeleton filter /></Loading>}>
          <RecordList accountId={user.id} searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
