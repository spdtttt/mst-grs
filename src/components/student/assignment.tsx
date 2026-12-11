import Link from "next/link";
import { notFound } from "next/navigation";
import { MdArrowBack, MdAttachFile } from "react-icons/md";
import type { User } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { fileSize } from "@/src/lib/attachments";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Bangkok" });

// หน้ารายละเอียดภาระงานที่ครูมอบหมาย: อยู่ใต้ rolePage("student") ซึ่งรอ params ภายใต้ Suspense ให้แล้ว
// ค้นด้วย id + studentCode จาก session ในคำสั่งเดียว: id ของงานคนอื่นได้ 404 เหมือน id ที่ไม่มีอยู่ (ไม่บอกว่ามีงานนี้)
export async function Assignment({ user, params }: { user: User; params: Promise<Record<string, string>> }): Promise<React.JSX.Element> {
  const { id } = await params;
  if (!user.studentCode || !UUID.test(id)) notFound();
  const a = await prisma.gradeAssignment.findFirst({
    where: { id, gradeRecord: { studentCode: user.studentCode } },
    select: {
      details: true, dueAt: true, createdAt: true,
      files: { select: { id: true, name: true, size: true }, orderBy: { createdAt: "asc" } },
      gradeRecord: {
        select: { subjectCode: true, subjectName: true, credit: true, teachers: true, year: true, semester: true, originalGrade: true },
      },
    },
  });
  if (!a) notFound();
  const r = a.gradeRecord;

  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <Link href="/std/dashboard" className="text-secondary hover:text-brand inline-flex items-center gap-1 text-sm">
        <MdArrowBack className="size-4" /> กลับหน้าหลัก
      </Link>
      <header className="mt-3">
        <p className="text-xl text-[#4e5155] font-medium">รายละเอียดภาระงาน</p>
      </header>

      <section className="mt-6 bg-white p-5 sm:p-6">
        <p className="text-secondary font-mono text-sm">{r.subjectCode}</p>
        <h1 className="text-ink mt-1 text-lg font-medium">{r.subjectName}</h1>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-[6rem_5rem_6rem_1fr]">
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
            <dd className="font-medium text-red-600">{r.originalGrade}</dd>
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
      </section>

      <section className="mt-3 bg-white p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-muted text-xs">กำหนดส่ง</p>
            <p className="text-ink font-medium">{dateTime.format(a.dueAt)}</p>
          </div>
          <div>
            <p className="text-muted text-xs">มอบหมายเมื่อ</p>
            <p className="text-ink">{dateTime.format(a.createdAt)}</p>
          </div>
        </div>

        <h2 className="text-ink mt-6 font-medium">รายละเอียดงาน</h2>
        {/* whitespace-pre-wrap: คงการขึ้นบรรทัดใหม่ที่ครูพิมพ์ไว้ (React escape ข้อความให้แล้ว ไม่ต้องกลัว HTML แทรก) */}
        <p className="text-ink mt-2 text-sm leading-relaxed whitespace-pre-wrap break-words">{a.details}</p>

        <h2 className="text-ink mt-6 font-medium">ไฟล์แนบ</h2>
        {a.files.length > 0 ? (
          // ลิงก์ไป route ที่เช็คสิทธิ์แล้ว redirect ไป signed URL ของ R2 (bucket ไม่มี URL สาธารณะ)
          <ul className="mt-2 grid gap-2">
            {a.files.map((f) => (
              <li key={f.id}>
                <a
                  href={`/api/assignment-files/${f.id}`}
                  className="border-line text-ink hover:border-brand hover:text-brand inline-flex max-w-full items-center gap-2 border px-3 py-2 text-sm"
                >
                  <MdAttachFile className="text-secondary size-4 shrink-0" />
                  <span className="truncate">{f.name}</span>
                  <span className="text-muted shrink-0 text-xs">({fileSize(f.size)})</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted mt-2 text-sm">ไม่มีไฟล์แนบ</p>
        )}
      </section>
    </main>
  );
}
