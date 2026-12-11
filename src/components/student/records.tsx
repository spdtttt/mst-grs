import { Suspense } from "react";
import Link from "next/link";
import { MdAttachFile } from "react-icons/md";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { BUTTON, STATUS, buttonBase, dateTime } from "@/src/components/student/status";
import { Loading, ListSkeleton } from "@/src/components/skeleton";

// ภาระงานที่ยังต้องทำ: เฉพาะรายการที่อยู่ในสถานะ assigned (ส่งงานแล้วหรือขั้นถัดไปไม่แสดง) เรียงตามกำหนดส่งที่ใกล้ที่สุดก่อน
// อ่าน DB ตรงๆ ได้: อยู่ใต้ rolePage("student") และกรองด้วย studentCode จาก session เท่านั้น (ไม่รับจาก URL)
async function AssignmentList({ studentCode }: { studentCode: string | null }): Promise<React.JSX.Element> {
  const assignments = studentCode
    ? await prisma.gradeAssignment.findMany({
        where: { gradeRecord: { studentCode, process: "assigned" } },
        select: {
          id: true, dueAt: true, files: { select: { id: true, name: true }, orderBy: { createdAt: "asc" } },
          gradeRecord: { select: { subjectCode: true, subjectName: true, teachers: true, year: true, semester: true, process: true } },
        },
        orderBy: { dueAt: "asc" },
      })
    : [];

  if (assignments.length === 0) {
    return <p className="text-muted bg-white p-6 text-sm">ยังไม่มีภาระงานที่ได้รับมอบหมาย</p>;
  }
  return (
    <>
      <h2 className="text-ink text-lg font-medium">
        ภาระงานทั้งหมด <span className="text-muted text-sm">({assignments.length} รายการ)</span>
      </h2>
      <ul className="mt-4 grid gap-3">
        {assignments.map((a) => {
          const r = a.gradeRecord;
          const s = STATUS[r.process];
          return (
            <li key={a.id} className="grid gap-4 bg-white p-5 desk:grid-cols-[1fr_auto] desk:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-secondary font-mono text-sm">{r.subjectCode}</span>
                  <span className={`px-2 py-0.5 text-xs font-medium ${s.badge}`}>{s.label}</span>
                </div>
                <p className="text-ink mt-1 font-medium">{r.subjectName}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-[5rem_11rem_1fr]">
                  <div>
                    <dt className="text-muted text-xs">ภาคเรียน</dt>
                    <dd className="text-ink">{r.semester}/{r.year}</dd>
                  </div>
                  <div>
                    <dt className="text-muted text-xs">กำหนดส่ง</dt>
                    <dd className="text-ink font-medium">{dateTime.format(a.dueAt)}</dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-muted text-xs">ครูผู้สอน</dt>
                    <dd className="text-ink">
                      {r.teachers.map((t) => (
                        <p key={t}>{t}</p>
                      ))}
                    </dd>
                  </div>
                </dl>
                {a.files.length > 0 && (
                  <ul className="mt-3 grid gap-1" aria-label="ไฟล์แนบ">
                    {a.files.map((f) => (
                      <li key={f.id} className="text-secondary flex items-center gap-1 text-xs">
                        <MdAttachFile className="size-4 shrink-0" />
                        <span className="truncate">{f.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Link
                href={`/std/assignments/${a.id}`}
                aria-label={`ดูรายละเอียด ${r.subjectCode} ${r.subjectName}`}
                className={`${buttonBase} ${BUTTON.detail} block text-center`}>
                ดูรายละเอียด
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function Records({ user }: { user: User }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">งานที่คุณครูมอบหมายแล้ว</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><ListSkeleton /></Loading>}>
          <AssignmentList studentCode={user.studentCode} />
        </Suspense>
      </section>
    </main>
  );
}
