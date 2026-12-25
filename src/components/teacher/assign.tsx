import Link from "next/link";
import { notFound } from "next/navigation";
import { MdArrowBack } from "react-icons/md";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { filterQuery, type SearchParams } from "@/src/lib/paging";
import { assignableWhere } from "@/src/lib/grade-assignments";
import { STATUS } from "@/src/components/student/status";
import { AssignForm } from "@/src/components/teacher/assign-form";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Date -> ค่าของ <input type="datetime-local"> เป็นเวลาไทย (ประเทศไทยไม่มีเวลาออมแสง บวก 7 ชั่วโมงตรงๆ ได้)
function bangkokLocal(d: Date): string {
  return new Date(d.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

// หน้ามอบหมายงาน /teacher/assign/[id] (id ของ grade_records): อยู่ใต้ rolePage("teacher") ซึ่งรอ params ภายใต้ Suspense ให้แล้ว
// เปิดได้เฉพาะรายการที่ครูคนนี้เป็นครูผู้สอนและสถานะ requested (มอบหมายงาน), submitted (มอบหมายงานเพิ่ม = แก้งานเดิม)
// หรือ assigned (แก้ไขงาน ระหว่างรอนักเรียนส่ง)
// query string = ตัวกรองและเลขหน้าของหน้าหลักที่กดมา: ใช้พากลับไปที่เดิม
export async function Assign({
  user, params, searchParams,
}: { user: User; params: Promise<Record<string, string>>; searchParams: SearchParams }): Promise<React.JSX.Element> {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const r = await prisma.gradeRecord.findFirst({
    where: assignableWhere(id, user.id),
    select: {
      subjectCode: true, subjectName: true, classroom: true, studentCode: true, studentName: true, rollNumber: true,
      year: true, semester: true, originalGrade: true, process: true,
      assignment: {
        select: { details: true, dueAt: true, updatedAt: true, files: { select: { id: true, name: true, size: true }, orderBy: { createdAt: "asc" } } },
      },
    },
  });
  if (!r) notFound();
  const again = r.process === "submitted";
  const edit = r.process === "assigned";
  const s = STATUS[r.process];
  const back = `/teacher/dashboard${filterQuery(await searchParams)}`;

  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <Link href={back} className="text-secondary hover:text-brand inline-flex items-center gap-1 text-sm">
        <MdArrowBack className="size-4" /> กลับหน้าหลัก
      </Link>
      <header className="mt-3">
        <p className="text-xl text-[#4e5155] font-medium">{again ? "มอบหมายงานเพิ่ม" : edit ? "แก้ไขงาน" : "มอบหมายงาน"}</p>
      </header>

      <section className="mt-6 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-secondary font-mono text-sm">{r.subjectCode}</span>
          <span className={`px-2 py-0.5 text-xs font-medium ${s.badge}`}>{s.label}</span>
        </div>
        <h1 className="text-ink mt-1 text-lg font-medium">{r.subjectName}</h1>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-[1fr_6rem_5rem_5rem]">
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
            <dd className="font-medium text-red-600">{r.originalGrade}</dd>
          </div>
        </dl>
      </section>

      {again && (
        <p className="bg-warning-soft text-status-amber mt-3 px-5 py-3 text-sm">
          นักเรียนส่งงานแล้ว: แก้งานแล้วบันทึก สถานะจะกลับเป็น &quot;มอบหมายงานแล้ว&quot; และนักเรียนต้องส่งงานใหม่
        </p>
      )}

      <section className="mt-3 bg-white p-5 sm:p-6">
        <AssignForm
          recordId={id}
          back={back}
          again={again}
          edit={edit}
          initial={{
            details: r.assignment?.details ?? "",
            dueAt: r.assignment ? bangkokLocal(r.assignment.dueAt) : "",
            files: r.assignment?.files ?? [],
            version: r.assignment?.updatedAt.toISOString() ?? "",
          }}
        />
      </section>
    </main>
  );
}
