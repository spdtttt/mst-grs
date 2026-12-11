import { Suspense } from "react";
import { prisma } from "@/src/lib/prisma";
import { Prisma } from "@/src/generated/prisma/client";
import { PAGE_SIZE, likePattern, pageOf, param, type SearchParams } from "@/src/lib/paging";
import { GRADE_HEADERS } from "@/src/lib/grade-records";
import { AccountImport } from "@/src/components/admin/account-import";
import { GradeRecordTable, type GradeRecordRowData } from "@/src/components/admin/grade-record-table";
import { Loading, TableSkeleton } from "@/src/components/skeleton";

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
// กรองภาคเรียน/สถานะ/ค้นหาและแบ่งหน้าฝั่ง server จาก query string
// SQL ตรง: ค้นชื่อครูแบบบางส่วนใน array (array_to_string) ซึ่ง where ของ Prisma ทำไม่ได้
// ORDER BY process เรียงตามลำดับใน enum (pending 0% ไปถึง completed 100%) ไม่ใช่ตามตัวอักษร
async function GradeRecordList({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
  const sp = await searchParams;
  const [term, process, q] = [param(sp, "term"), param(sp, "process"), param(sp, "q")];
  // "2/2568" -> ภาคเรียน 2 ปี 2568
  const [semester = "", year = ""] = term.split("/");
  const like = likePattern(q);
  const where = Prisma.join(
    [
      Prisma.sql`TRUE`,
      ...(term ? [Prisma.sql`semester = ${semester} AND year = ${year}`] : []),
      ...(process ? [Prisma.sql`process::text = ${process}`] : []),
      ...(q
        ? [Prisma.sql`(subject_code ILIKE ${like} OR subject_name ILIKE ${like} OR student_code ILIKE ${like}
            OR student_name ILIKE ${like} OR array_to_string(teachers, ' ') ILIKE ${like})`]
        : []),
    ],
    " AND ",
  );
  const [count, terms, [{ total }]] = await Promise.all([
    prisma.gradeRecord.count(),
    // groupBy เป็น GROUP BY ในฐานข้อมูล: findMany({ distinct }) ของ Prisma ดึงทุกแถวมากรองซ้ำในหน่วยความจำ
    prisma.gradeRecord.groupBy({ by: ["year", "semester"], orderBy: [{ year: "desc" }, { semester: "desc" }] }),
    prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM grade_records WHERE ${where}`,
  ]);
  const { page, pages, offset } = pageOf(sp, total);
  const records = await prisma.$queryRaw<GradeRecordRowData[]>`
    SELECT id, subject_code AS "subjectCode", subject_name AS "subjectName", credit, classroom, teachers,
           student_code AS "studentCode", student_name AS "studentName", roll_number AS "rollNumber",
           year, semester, original_grade AS "originalGrade", process
    FROM grade_records WHERE ${where}
    ORDER BY process, year DESC, semester DESC, subject_code, student_code
    LIMIT ${PAGE_SIZE} OFFSET ${offset}`;

  return (
    <div className="bg-white">
      <h2 className="text-ink px-6 pt-6 pb-4 text-lg font-medium">
        รายการผลการเรียนคงค้างทั้งหมด <span className="text-muted text-sm">({count} รายการ)</span>
      </h2>
      {count === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ยังไม่มีรายการ นำเข้าไฟล์ได้จากด้านบน</p>
      ) : (
        <GradeRecordTable
          records={records}
          terms={terms.map((t) => `${t.semester}/${t.year}`)}
          page={page}
          pages={pages}
          total={total}
        />
      )}
    </div>
  );
}

export default function Import({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">นำเข้าไฟล์ผลการเรียนคงค้าง</p>
      </header>
      <section className="mt-6">
        <AccountImport role="grade" headers={GRADE_HEADERS} />
      </section>
      <section className="mt-6">
        <Suspense fallback={<Loading><TableSkeleton /></Loading>}>
          <GradeRecordList searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
