import { Suspense } from "react";
import { prisma } from "@/src/lib/prisma";
import { Prisma } from "@/src/generated/prisma/client";
import { PAGE_SIZE, likePattern, pageOf, param, type SearchParams } from "@/src/lib/paging";
import { IMPORT_HEADERS } from "@/src/lib/accounts/parse-rows";
import { StudentForm } from "@/src/components/admin/student-form";
import { AccountImport } from "@/src/components/admin/account-import";
import { ClearStudentsButton, StudentTable, type StudentRowData } from "@/src/components/admin/student-table";
import { Loading, TableSkeleton } from "@/src/components/skeleton";

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
// กรองชั้น/ห้อง/ค้นหาและแบ่งหน้าฝั่ง server จาก query string (ไม่ส่งเลขบัตรไปด้วย)
// SQL ตรง: ต้องเรียงชั้น/ห้องเป็นตัวเลข ("1/10" ต่อจาก "1/9" ไม่ใช่ "1/1") ซึ่ง orderBy ของ Prisma ทำไม่ได้
async function StudentList({ searchParams }: { searchParams: SearchParams }): Promise<React.JSX.Element> {
  const sp = await searchParams;
  const [grade, room, q] = [param(sp, "grade"), param(sp, "room"), param(sp, "q")];
  const where = Prisma.join(
    [
      Prisma.sql`role = 'student'`,
      ...(grade ? [Prisma.sql`split_part(classroom, '/', 1) = ${grade}`] : []),
      ...(room ? [Prisma.sql`split_part(classroom, '/', 2) = ${room}`] : []),
      ...(q ? [Prisma.sql`(full_name ILIKE ${likePattern(q)} OR student_code ILIKE ${likePattern(q)})`] : []),
    ],
    " AND ",
  );
  const [count, [{ total }]] = await Promise.all([
    prisma.account.count({ where: { role: "student" } }),
    prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM accounts WHERE ${where}`,
  ]);
  const { page, pages, offset } = pageOf(sp, total);
  const students = await prisma.$queryRaw<StudentRowData[]>`
    SELECT id, name_prefix AS "namePrefix", first_name AS "firstName", last_name AS "lastName",
           full_name AS "fullName", student_code AS "studentCode", classroom, roll_number AS "rollNumber"
    FROM accounts WHERE ${where}
    ORDER BY substring(classroom from '^([0-9]+)/')::int, substring(classroom from '/([0-9]+)$')::int, roll_number, student_code
    LIMIT ${PAGE_SIZE} OFFSET ${offset}`;

  return (
    <div className="bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6 pb-4">
        <h2 className="text-ink text-lg font-medium">
          นักเรียนทั้งหมด <span className="text-muted text-sm">({count} คน)</span>
        </h2>
        {count > 0 && <ClearStudentsButton count={count} />}
      </div>
      {count === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ยังไม่มีนักเรียน เพิ่มได้จากฟอร์มหรือนำเข้าไฟล์ด้านบน</p>
      ) : (
        <StudentTable students={students} page={page} pages={pages} total={total} />
      )}
    </div>
  );
}

export default function Students({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายชื่อนักเรียน</p>
      </header>
      <section className="mt-6">
        <StudentForm />
      </section>
      <section className="mt-6">
        <AccountImport role="student" headers={IMPORT_HEADERS.student} />
      </section>
      <section className="mt-6">
        <Suspense fallback={<Loading><TableSkeleton /></Loading>}>
          <StudentList searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
