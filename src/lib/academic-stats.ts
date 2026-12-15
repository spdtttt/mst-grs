import { prisma } from "@/src/lib/prisma";
import { getCurrentUser } from "@/src/lib/auth/session";
import type { Status } from "@/src/lib/domain";

// หน้าภาพรวมและรายชื่อนักเรียนทั้งโรงเรียน: ฝ่ายวัดผลและผู้บริหาร (manager ใช้ component เดียวกัน อ่านอย่างเดียว)
export async function canViewSchoolStats(): Promise<boolean> {
  const user = await getCurrentUser();
  return user?.role === "academic" || user?.role === "manager";
}

// แถวสรุปของกลุ่มหนึ่ง (รายวิชา-ภาคเรียน หรือระดับชั้น): todo = ยังไม่เสร็จ, done = completed
export type ProgressRow = { key: string; label: string; total: number; todo: number; done: number };

export type SubjectRow = ProgressRow & { code: string; year: string; semester: string };

export type AcademicOverview = {
  total: number;
  students: number;
  byStatus: Record<Status, number>;
  byGrade: ProgressRow[];
  bySubject: SubjectRow[];
};

// ภาพรวมทั้งโรงเรียนของฝ่ายวัดผล (หน้าครูนับเฉพาะรายการของครูคนนั้น)
// นับจากแถวที่ยังอยู่ในระบบ: completed ถูกย้ายขึ้น Google Drive แล้วลบหลังปิดระบบ ตัวเลขจึงเป็นของรอบที่เปิดอยู่
// groupBy ในฐานข้อมูล 2 ครั้ง + นับนักเรียนไม่ซ้ำ 1 ครั้ง พร้อมกัน: ไม่ดึงทุกแถวมานับเอง
// null = ไม่ใช่ฝ่ายวัดผลหรือผู้บริหาร (เช็คซ้ำแม้หน้าอยู่ใต้ rolePage: ฟังก์ชันนี้ไม่ผูกกับหน้า)
export async function getAcademicOverview(): Promise<AcademicOverview | null> {
  if (!(await canViewSchoolStats())) return null;

  const [subjects, classrooms, [{ students }]] = await Promise.all([
    prisma.gradeRecord.groupBy({ by: ["subjectCode", "subjectName", "year", "semester", "process"], _count: { _all: true } }),
    // ระดับชั้นแยกจาก classroom ("3/2" -> 3) ใน JS: groupBy ของ Prisma ใช้ split_part ไม่ได้ และห้องมีไม่กี่สิบห้อง
    prisma.gradeRecord.groupBy({ by: ["classroom", "process"], _count: { _all: true } }),
    prisma.$queryRaw<{ students: number }[]>`SELECT count(DISTINCT student_code)::int AS students FROM grade_records`,
  ]);

  const byStatus: Record<Status, number> = {
    pending: 0, requested: 0, assigned: 0, submitted: 0, teacher_approved: 0, completed: 0,
  };
  const subjectRows = new Map<string, SubjectRow>();
  for (const g of subjects) {
    const n = g._count._all;
    byStatus[g.process] += n;
    const key = `${g.subjectCode}|${g.year}|${g.semester}`;
    const row = subjectRows.get(key) ?? {
      key, code: g.subjectCode, label: g.subjectName, year: g.year, semester: g.semester,
      total: 0, todo: 0, done: 0,
    };
    // วิชาเดียวกันสะกดชื่อต่างกันในภาคเรียนเดียว: เลือกชื่อแบบคงที่ (ลำดับจาก groupBy ไม่แน่นอน ชื่อจะได้ไม่สลับทุกครั้งที่โหลด)
    if (g.subjectName.localeCompare(row.label) < 0) row.label = g.subjectName;
    add(row, g.process, n);
    subjectRows.set(key, row);
  }

  const gradeRows = new Map<string, ProgressRow>();
  for (const g of classrooms) {
    // "03/2" กับ "3/2" เป็นชั้นเดียวกัน (Number ตัดเลข 0 นำหน้า), รูปแบบที่ไม่ใช่ "ชั้น/ห้อง" รวมไว้แถวเดียว
    const m = /^(\d+)\s*\//.exec(g.classroom);
    const grade = m ? String(Number(m[1])) : "";
    const row = gradeRows.get(grade) ?? { key: grade, label: grade ? `ม.${grade}` : "ไม่ระบุชั้น", total: 0, todo: 0, done: 0 };
    add(row, g.process, g._count._all);
    gradeRows.set(grade, row);
  }

  return {
    total: Object.values(byStatus).reduce((a, b) => a + b, 0),
    students,
    byStatus,
    // ระดับชั้นเรียงเป็นตัวเลข, รายวิชาเรียงภาคเรียนล่าสุดก่อนแบบหน้าครู
    // "ไม่ระบุชั้น" (key ว่าง) อยู่ท้ายสุด
    byGrade: [...gradeRows.values()].sort((a, b) => (a.key ? Number(a.key) : Infinity) - (b.key ? Number(b.key) : Infinity)),
    bySubject: [...subjectRows.values()].sort(
      (a, b) => b.year.localeCompare(a.year) || b.semester.localeCompare(a.semester) || a.code.localeCompare(b.code),
    ),
  };
}

function add(row: ProgressRow, process: Status, n: number): void {
  row.total += n;
  if (process === "completed") row.done += n;
  else row.todo += n;
}
