import { prisma } from "@/src/lib/prisma";
import { Prisma } from "@/src/generated/prisma/client";
import { canViewSchoolStats } from "@/src/lib/academic-stats";
import { likePattern, pageOf, param, type SearchParams } from "@/src/lib/paging";
import type { Status } from "@/src/lib/domain";

export type StudentSubject = {
  id: string; subjectCode: string; subjectName: string; year: string; semester: string;
  originalGrade: string; newGrade: string | null; process: Status;
};
// passed = รายการ completed (ฝ่ายวัดผลอนุมัติแล้ว), pending = รายการที่ยังไม่ completed
export type StudentSummary = {
  studentCode: string; studentName: string; classroom: string; rollNumber: number; passed: number; pending: number;
  subjects: StudentSubject[];
};

const STUDENT_PAGE_SIZE = 20;

// นักเรียนหนึ่งคนต่อหนึ่งแถว จาก grade_records (ไม่ผูกกับ accounts: นักเรียนถูกล้างตอนขึ้นปีใหม่แต่รายการยังอยู่)
// ชื่อ/ห้อง/เลขที่ เอาจากรายการภาคเรียนล่าสุด: นักเรียนที่ติดหลายปีมีห้องต่างกันในแต่ละรายการ (ปีก่อน 2/3 ปีนี้ 3/3)
const STUDENTS = Prisma.sql`
  SELECT student_code AS "studentCode",
         (array_agg(student_name ORDER BY year DESC, semester DESC, created_at DESC))[1] AS "studentName",
         (array_agg(classroom ORDER BY year DESC, semester DESC, created_at DESC))[1] AS classroom,
         (array_agg(roll_number ORDER BY year DESC, semester DESC, created_at DESC))[1] AS "rollNumber",
         count(*) FILTER (WHERE process = 'completed')::int AS passed,
         count(*) FILTER (WHERE process <> 'completed')::int AS pending
  FROM grade_records GROUP BY student_code`;

// หน้ารายชื่อนักเรียนของฝ่ายวัดผล/ผู้บริหาร: done = false นักเรียนที่ยังมีรายการไม่เสร็จ, true = เสร็จครบทุกรายการ
// นักเรียนที่ไม่มีแถวใน grade_records ไม่อยู่ในทั้งสองหน้า (GROUP BY จากตารางนี้)
// ?grade=3&room=2&q=ชื่อหรือรหัส&page=2 กรองตามห้องล่าสุดของนักเรียน ค่าจาก URL ส่งเป็นพารามิเตอร์เท่านั้น
// วิชาของนักเรียนในหน้านั้น (ไม่เกิน 20 คน) ดึงอีก query เดียวแล้วส่งไปกับแถว: ปุ่มดูรายละเอียดไม่ต้องโหลดเพิ่ม
export async function getStudentSummaries(
  searchParams: SearchParams, done: boolean,
): Promise<{ students: StudentSummary[]; total: number; page: number; pages: number }> {
  if (!(await canViewSchoolStats())) return { students: [], total: 0, page: 1, pages: 1 };
  const sp = await searchParams;
  const [grade, room, q] = [param(sp, "grade"), param(sp, "room"), param(sp, "q")];
  const like = likePattern(q);
  const where = Prisma.join(
    [
      done ? Prisma.sql`pending = 0` : Prisma.sql`pending > 0`,
      // ltrim '0': ห้องในไฟล์อาจเป็น "03/2" (นำเข้าไม่ตัดเลข 0 นำหน้า) ให้ตรงกับตัวกรอง ม.3 และตัวเลขในหน้าภาพรวม
      ...(grade ? [Prisma.sql`ltrim(split_part(classroom, '/', 1), '0') = ltrim(${grade}, '0')`] : []),
      ...(room ? [Prisma.sql`ltrim(split_part(classroom, '/', 2), '0') = ltrim(${room}, '0')`] : []),
      ...(q ? [Prisma.sql`("studentName" ILIKE ${like} OR "studentCode" ILIKE ${like})`] : []),
    ],
    " AND ",
  );
  const [{ total }] = await prisma.$queryRaw<{ total: number }[]>`
    WITH s AS (${STUDENTS}) SELECT count(*)::int AS total FROM s WHERE ${where}`;
  const { page, pages, offset } = pageOf(sp, total, STUDENT_PAGE_SIZE);
  const rows = await prisma.$queryRaw<Omit<StudentSummary, "subjects">[]>`
    WITH s AS (${STUDENTS}) SELECT * FROM s WHERE ${where}
    ORDER BY substring(classroom from '^([0-9]+)/')::int, substring(classroom from '/([0-9]+)$')::int, "rollNumber", "studentCode"
    LIMIT ${STUDENT_PAGE_SIZE} OFFSET ${offset}`;
  if (rows.length === 0) return { students: [], total, page, pages };

  const subjects = await prisma.gradeRecord.findMany({
    where: { studentCode: { in: rows.map((r) => r.studentCode) } },
    select: {
      id: true, studentCode: true, subjectCode: true, subjectName: true, year: true, semester: true,
      originalGrade: true, newGrade: true, process: true,
    },
    orderBy: [{ year: "desc" }, { semester: "desc" }, { subjectCode: "asc" }],
  });
  const byStudent = new Map<string, StudentSubject[]>();
  for (const { studentCode, ...s } of subjects) byStudent.set(studentCode, [...(byStudent.get(studentCode) ?? []), s]);
  return { students: rows.map((r) => ({ ...r, subjects: byStudent.get(r.studentCode) ?? [] })), total, page, pages };
}

export type GradeStudents = { grade: string; done: number; todo: number };

// กราฟจำนวนนักเรียนในหน้าภาพรวม: นับนักเรียน (ไม่ใช่รายการ) ต่อระดับชั้น แยกแก้ครบแล้ว (pending = 0) กับยังไม่ครบ
// ระดับชั้นมาจากห้องล่าสุดของนักเรียน (STUDENTS) แบบเดียวกับหน้ารายชื่อ ตัดเลข 0 นำหน้า, "" = ห้องที่ไม่ใช่รูปแบบ ชั้น/ห้อง
export async function getStudentsByGrade(): Promise<GradeStudents[]> {
  if (!(await canViewSchoolStats())) return [];
  return prisma.$queryRaw<GradeStudents[]>`
    WITH s AS (${STUDENTS}),
    g AS (
      SELECT coalesce(substring(classroom from '^0*([0-9]+)/'), '') AS grade,
             count(*) FILTER (WHERE pending = 0)::int AS done,
             count(*) FILTER (WHERE pending > 0)::int AS todo
      FROM s GROUP BY 1
    )
    SELECT * FROM g ORDER BY nullif(grade, '')::int NULLS LAST`;
}
