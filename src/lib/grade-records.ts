import { prisma } from "@/src/lib/prisma";
import { getCurrentUser } from "@/src/lib/auth/session";
import { cleanThai, splitTeacherName, type RowError, type SheetRow } from "@/src/lib/accounts/parse-rows";
import { errorResponse, readImportRows } from "@/src/lib/accounts/import";
import { checkId, fail, nullIfNotFound, requireAdmin, type Failure } from "@/src/lib/accounts/managers";
import { audit, GRADE_AUDIT_SELECT, type AuditAction } from "@/src/lib/audit";
import { checkSystemOpen } from "@/src/lib/open-period";
import { deleteObjects } from "@/src/lib/r2";
import { requireTeacher } from "@/src/lib/grade-assignments";
import { notifyStatusChange } from "@/src/lib/notifications";
import { NEW_GRADES, type Status } from "@/src/lib/domain";
import { Prisma } from "@/src/generated/prisma/client";
import { likePattern, pageOf, param, type SearchParams } from "@/src/lib/paging";

// คอลัมน์ของไฟล์ผลการเรียนคงค้างจากระบบของโรงเรียน ("กลุ่มที่" มีในไฟล์แต่ไม่ได้ใช้)
export const GRADE_HEADERS = [
  "รหัสวิชา", "ชื่อวิชา", "หน่วยกิต", "ชั้น/ห้อง", "ครูผู้สอน", "เลขประจำตัว", "ชื่อ-นามสกุล", "เลขที่",
  "ปีการศึกษา", "ภาคเรียนที่", "ผลการเรียน",
];

// ผลการเรียนที่นับเป็นคงค้าง: ไฟล์ส่ง 0 มาเป็นตัวเลข
const GRADES = ["0", "ร", "มส", "มผ"];

type GradeRow = Prisma.GradeRecordCreateManyInput;

// "1.ชื่อ1 นามสกุล1 2.ชื่อ2 นามสกุล2" -> ["ชื่อ1 นามสกุล1", "ชื่อ2 นามสกุล2"]
// แยกที่เลขลำดับ "1." "2." ไม่ใช่ช่องว่าง (ชื่อกับนามสกุลมีช่องว่างคั่น) รับแบบมีจุลภาคคั่นด้วย
export function splitTeachers(value: string): string[] {
  return value
    .split(/\d+\s*\./)
    .map((t) => cleanThai(t.replace(/,/g, " ")))
    .filter(Boolean);
}

// "นางสาวปุณิกา พรหมมณี" -> "ปุณิกา พรหมมณี": เทียบชื่อครูโดยไม่สนคำนำหน้า เพราะในไฟล์กับในบัญชีอาจต่างกัน (เช่น นางสาว/นาง)
function teacherKey(name: string): string {
  const n = splitTeacherName(name);
  return n ? `${n.firstName} ${n.lastName}` : cleanThai(name);
}

type TeacherAccount = { id: string; namePrefix: string };
// ครูในระบบจัดกลุ่มตามชื่อ (ไม่มีคำนำหน้า): ชื่อ-นามสกุลเดียวกันอาจมีหลายคน
export type TeacherIndex = Map<string, TeacherAccount[]>;

// ครูทุกคนในระบบ: role หลักเป็น teacher หรือมี teacher เป็น role เพิ่มเติม
async function knownTeachers(): Promise<TeacherIndex> {
  const teachers = await prisma.account.findMany({
    where: { OR: [{ role: "teacher" }, { extraRoles: { some: { role: "teacher" } } }] },
    select: { id: true, namePrefix: true, firstName: true, lastName: true },
  });
  const index: TeacherIndex = new Map();
  for (const t of teachers) {
    const key = cleanThai(`${t.firstName} ${t.lastName}`);
    index.set(key, [...(index.get(key) ?? []), { id: t.id, namePrefix: t.namePrefix }]);
  }
  return index;
}

// บัญชีที่ตรงกับชื่อครูในไฟล์: ได้คนเดียว = ระบุตัวได้, ว่าง = ไม่มีในระบบ, หลายคน = ระบุตัวไม่ได้
// ชื่อซ้ำหลายคน (คำนำหน้าต่างกัน) ใช้คำนำหน้าในไฟล์ตัดสิน ถ้ายังไม่ได้คนเดียวคืนทุกคนที่ชื่อตรง
function findTeacher(name: string, teachersInSystem: TeacherIndex): TeacherAccount[] {
  const same = teachersInSystem.get(teacherKey(name)) ?? [];
  if (same.length <= 1) return same;
  const prefix = splitTeacherName(name)?.namePrefix;
  const byPrefix = same.filter((t) => t.namePrefix === prefix);
  return byPrefix.length === 1 ? byPrefix : same;
}

function parseRow(cell: (h: string) => string, teachersInSystem: TeacherIndex): GradeRow | string {
  const subjectCode = cell("รหัสวิชา").trim();
  const subjectName = cleanThai(cell("ชื่อวิชา"));
  const credit = cell("หน่วยกิต").trim();
  // "ม.3/2" -> "3/2" แบบเดียวกับ classroom ของนักเรียน (ไฟล์มีห้อง 0 ด้วย จึงไม่ตรวจช่วงห้อง)
  const classroom = cleanThai(cell("ชั้น/ห้อง")).replace(/^ม\.?\s*/, "").replace(/\s*\/\s*/, "/");
  const teachers = splitTeachers(cell("ครูผู้สอน"));
  const studentCode = cell("เลขประจำตัว").trim();
  const studentName = cleanThai(cell("ชื่อ-นามสกุล"));
  const rollNumber = Number(cell("เลขที่").trim());
  const year = cell("ปีการศึกษา").trim();
  const semester = cell("ภาคเรียนที่").trim();
  const originalGrade = cell("ผลการเรียน").trim();

  if (!subjectCode || !subjectName || !credit || !classroom || !studentCode || !studentName) return "ข้อมูลไม่ครบ";
  if (teachers.length === 0) return "ไม่มีครูผู้สอน";
  const found = teachers.map((t) => findTeacher(t, teachersInSystem));
  const missing = teachers.filter((_, i) => found[i].length === 0);
  if (missing.length > 0) return `ไม่พบครูผู้สอนในระบบ: ${missing.join(", ")}`;
  const ambiguous = teachers.filter((_, i) => found[i].length > 1);
  if (ambiguous.length > 0) return `มีครูชื่อนี้หลายคนในระบบ ใส่คำนำหน้าให้ตรงกับบัญชีของครู: ${ambiguous.join(", ")}`;
  if (!Number.isInteger(rollNumber) || rollNumber < 1 || rollNumber > 999) return "เลขที่ต้องเป็นตัวเลข 1-999";
  if (!/^\d{4}$/.test(year)) return "ปีการศึกษาต้องเป็นตัวเลข 4 หลัก เช่น 2568";
  if (!/^[1-3]$/.test(semester)) return "ภาคเรียนที่ต้องเป็น 1, 2 หรือ 3";
  if (!GRADES.includes(originalGrade)) return `ผลการเรียนต้องเป็น ${GRADES.join(", ")}`;
  return {
    subjectCode, subjectName, credit, classroom, teachers, teacherIds: found.map(([t]) => t.id), studentCode, studentName,
    rollNumber, year, semester, originalGrade,
  };
}

// ตรวจทุกแถว: มี error แถวเดียวก็ไม่บันทึกทั้งไฟล์ เหมือนนำเข้ารายชื่อ
// teachersInSystem: จาก knownTeachers() ครูผู้สอนทุกคนในแถวต้องมีบัญชีในระบบ และระบุตัวได้คนเดียว
export function parseGradeRows(
  rows: SheetRow[],
  teachersInSystem: TeacherIndex,
): { records: GradeRow[]; errors: RowError[] } {
  const records: GradeRow[] = [];
  const errors: RowError[] = [];
  for (const { cells, ...pos } of rows) {
    const result = parseRow((h) => String(cells[h] ?? ""), teachersInSystem);
    if (typeof result === "string") errors.push({ ...pos, message: result });
    else records.push(result);
  }
  return { records, errors };
}

// รับ multipart/form-data ช่อง file ตอบ { created, skipped } หรือ { message, errors } ถ้ามีแถวผิด (ไม่บันทึกอะไรเลย)
// แถวที่มีอยู่แล้ว (นักเรียน + วิชา + ปี + ภาคเรียนเดียวกัน) ข้ามไป ห้ามเขียนทับ: ครูอาจแก้ผลการเรียนแถวนั้นไปแล้ว
export async function importGradeRecords(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return errorResponse(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "admin") return errorResponse(403, "ไม่มีสิทธิ์นำเข้าผลการเรียน");

  const [rows, teachersInSystem] = await Promise.all([readImportRows(request, GRADE_HEADERS), knownTeachers()]);
  if (rows instanceof Response) return rows;
  const { records, errors } = parseGradeRows(rows, teachersInSystem);
  if (errors.length > 0) return errorResponse(400, "ข้อมูลในไฟล์ไม่ถูกต้อง", errors);

  // skipDuplicates = ON CONFLICT DO NOTHING: แถวซ้ำในไฟล์เดียวกันก็ถูกข้ามด้วย
  const { count } = await prisma.gradeRecord.createMany({ data: records, skipDuplicates: true });
  await audit("grade.import", null, { created: count, skipped: records.length - count });
  return Response.json({ created: count, skipped: records.length - count });
}

export async function deleteGradeRecord(id: unknown): Promise<{ ok: true } | Failure> {
  const denied = await requireAdmin("จัดการผลการเรียน");
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  // ไฟล์แนบของงานใน R2 ไม่ลบตาม cascade: เก็บ key ไว้ลบหลังลบแถวสำเร็จ
  const files = await prisma.gradeAssignmentFile.findMany({ where: { assignment: { gradeRecordId: checked } }, select: { key: true } });
  const deleted = await prisma.gradeRecord.delete({ where: { id: checked }, select: GRADE_AUDIT_SELECT }).catch(nullIfNotFound);
  if (!deleted) return fail(404, "ไม่พบรายการนี้ อาจถูกลบไปแล้ว");
  await deleteObjects(files.map((f) => f.key));
  await audit("grade.delete", checked, deleted);
  return { ok: true };
}

// นักเรียนยื่นคำร้องแก้ผลการเรียน: pending -> requested เฉพาะรายการของตัวเองและในช่วงเปิดระบบ
// เงื่อนไขทั้งหมดอยู่ใน where ของคำสั่งเดียว: แถวของคนอื่นหรือที่ยื่นไปแล้วไม่โดนแตะ (กดซ้ำ/สองแท็บพร้อมกันก็เปลี่ยนครั้งเดียว)
export async function requestGradeRecord(id: unknown): Promise<{ ok: true } | Failure> {
  const user = await getCurrentUser();
  if (!user) return fail(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "student" || !user.studentCode) return fail(403, "ไม่มีสิทธิ์ยื่นคำร้อง");
  const closed = await checkSystemOpen(user.role);
  if (closed) return fail(403, closed);

  const NOT_REQUESTABLE = "ยื่นคำร้องรายการนี้ไม่ได้ อาจยื่นไปแล้ว กรุณาโหลดหน้าใหม่";
  const checked = checkId(id);
  if (typeof checked !== "string") return fail(404, NOT_REQUESTABLE);
  // AndReturn: ได้ข้อมูลรายการไว้บันทึก audit โดยไม่ต้อง query เพิ่ม
  const [row] = await prisma.gradeRecord.updateManyAndReturn({
    where: { id: checked, studentCode: user.studentCode, process: "pending" },
    data: { process: "requested", requestedAt: new Date() },
    select: GRADE_AUDIT_SELECT,
  });
  if (!row) return fail(409, NOT_REQUESTABLE);
  notifyStatusChange(checked, "pending", "requested");
  await audit("grade.request", checked, row);
  return { ok: true };
}

// ครูทำขั้นถัดไปของรายการ: ต้องเป็นครูผู้สอนของรายการ (teacher_ids) และสถานะต้องเป็น from อยู่ตอนนี้
// เงื่อนไขทั้งหมดอยู่ใน where ของ updateMany: กดซ้ำหรือครูสองคนกดพร้อมกัน เปลี่ยนได้ครั้งเดียว
async function teacherStep(
  action: AuditAction, id: unknown, from: "assigned" | "submitted" | "teacher_approved",
  data: Prisma.GradeRecordUpdateManyMutationInput, notAllowed: string,
): Promise<{ ok: true } | Failure> {
  const user = await requireTeacher();
  if ("ok" in user) return user;
  const checked = checkId(id);
  if (typeof checked !== "string") return fail(404, notAllowed);
  const [row] = await prisma.gradeRecord.updateManyAndReturn({
    where: { id: checked, teacherIds: { has: user.id }, process: from },
    data,
    select: { ...GRADE_AUDIT_SELECT, newGrade: true },
  });
  if (!row) return fail(409, notAllowed);
  // แจ้งเตือนเฉพาะเมื่อสถานะเปลี่ยน (แก้ผลการเรียนที่ส่งไปแล้วไม่ส่ง process มา = ไม่แจ้ง)
  if (typeof data.process === "string") notifyStatusChange(checked, from, data.process);
  await audit(action, checked, row);
  return { ok: true };
}

// ปุ่ม "ยืนยันรับงาน": ครูได้รับงานที่นักเรียนส่งแล้ว assigned -> submitted
export async function confirmWorkReceived(id: unknown): Promise<{ ok: true } | Failure> {
  return teacherStep("grade.receive_work", id, "assigned", { process: "submitted", submittedAt: new Date() },
    "ยืนยันรับงานรายการนี้ไม่ได้ อาจยืนยันไปแล้วหรือสถานะเปลี่ยน กรุณาโหลดหน้าใหม่");
}

// ปุ่ม "ส่งผล": บันทึกผลการเรียนใหม่ submitted -> teacher_approved (รอฝ่ายวัดผลอนุมัติ)
export async function submitNewGrade(id: unknown, grade: unknown): Promise<{ ok: true } | Failure> {
  if (typeof grade !== "string" || !NEW_GRADES.includes(grade)) return fail(400, "กรุณาเลือกผลการเรียนใหม่");
  return teacherStep("grade.submit", id, "submitted", { process: "teacher_approved", newGrade: grade, teacherApprovedAt: new Date() },
    "ส่งผลรายการนี้ไม่ได้ อาจส่งไปแล้วหรือสถานะเปลี่ยน กรุณาโหลดหน้าใหม่");
}

// ปุ่ม "แก้ไขผล": ครูเปลี่ยนผลการเรียนใหม่ได้ระหว่างรอฝ่ายวัดผล (teacher_approved) สถานะไม่เปลี่ยน
// ไม่แตะ teacherApprovedAt: เก็บเวลาที่ส่งผลครั้งแรกไว้ (แสดงเป็น "ส่งผลเมื่อ" ในหน้ารออนุมัติ)
// อนุมัติไปแล้ว (completed) แก้ไม่ได้: where ต้องเป็น teacher_approved อยู่ตอนนี้
export async function editNewGrade(id: unknown, grade: unknown): Promise<{ ok: true } | Failure> {
  if (typeof grade !== "string" || !NEW_GRADES.includes(grade)) return fail(400, "กรุณาเลือกผลการเรียนใหม่");
  return teacherStep("grade.edit", id, "teacher_approved", { newGrade: grade },
    "แก้ไขผลรายการนี้ไม่ได้ อาจได้รับการอนุมัติแล้ว กรุณาโหลดหน้าใหม่");
}

export type OpenRecordRow = {
  id: string; subjectCode: string; subjectName: string; classroom: string; teachers: string[]; studentCode: string;
  studentName: string; rollNumber: number; year: string; semester: string; originalGrade: string; process: Status;
};
// หน้ารายการของฝ่ายวัดผลและของครูแบ่งหน้าละ 20 แถว
const ACADEMIC_PAGE_SIZE = 20;

// ตัวกรองชั้น/ห้อง/คำค้นของหน้ารายการ: ?grade=3&room=2&q=...
// ค่าจาก URL ส่งเข้า SQL เป็นพารามิเตอร์เท่านั้น (Prisma.sql), ค้นชื่อครูแบบบางส่วนใน array ซึ่ง where ของ Prisma ทำไม่ได้
// searchTeachers = false (หน้าของครู): ครูพิมพ์คำที่ตรงกับชื่อตัวเองแล้วจะเจอทุกแถว
function academicFilters(sp: Awaited<SearchParams>, searchTeachers = true): Prisma.Sql[] {
  const [grade, room, q] = [param(sp, "grade"), param(sp, "room"), param(sp, "q")];
  const like = likePattern(q);
  return [
    // ltrim '0': ห้องในไฟล์อาจเป็น "03/2" (นำเข้าไม่ตัดเลข 0 นำหน้า) ให้ตรงกับตัวกรอง ม.3 และตัวเลขในหน้าภาพรวม
    ...(grade ? [Prisma.sql`ltrim(split_part(classroom, '/', 1), '0') = ltrim(${grade}, '0')`] : []),
    ...(room ? [Prisma.sql`ltrim(split_part(classroom, '/', 2), '0') = ltrim(${room}, '0')`] : []),
    ...(q
      ? [Prisma.sql`(subject_code ILIKE ${like} OR subject_name ILIKE ${like} OR student_code ILIKE ${like}
          OR student_name ILIKE ${like}
          ${searchTeachers ? Prisma.sql`OR array_to_string(teachers, ' ') ILIKE ${like}` : Prisma.empty})`]
      : []),
  ];
}

// หน้ารายการคงค้างของฝ่ายวัดผล: ทุกรายการที่ยังไม่ completed กรองและแบ่งหน้าฝั่ง server
// SQL ตรง: เรียงชั้น/ห้องเป็นตัวเลข ("3/10" ต่อจาก "3/9") ซึ่ง orderBy ของ Prisma ทำไม่ได้
export async function getOpenGradeRecords(
  searchParams: SearchParams,
): Promise<{ records: OpenRecordRow[]; total: number; page: number; pages: number }> {
  const user = await getCurrentUser();
  if (user?.role !== "academic") return { records: [], total: 0, page: 1, pages: 1 };
  const sp = await searchParams;
  const where = Prisma.join([Prisma.sql`process <> 'completed'`, ...academicFilters(sp)], " AND ");
  const [{ total }] = await prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM grade_records WHERE ${where}`;
  const { page, pages, offset } = pageOf(sp, total, ACADEMIC_PAGE_SIZE);
  // ORDER BY process เรียงตามลำดับใน enum (pending -> requested -> assigned -> submitted -> teacher_approved) ไม่ใช่ตามตัวอักษร
  const records = await prisma.$queryRaw<OpenRecordRow[]>`
    SELECT id, subject_code AS "subjectCode", subject_name AS "subjectName", classroom, teachers,
           student_code AS "studentCode", student_name AS "studentName", roll_number AS "rollNumber",
           year, semester, original_grade AS "originalGrade", process
    FROM grade_records WHERE ${where}
    ORDER BY process, substring(classroom from '^([0-9]+)/')::int, substring(classroom from '/([0-9]+)$')::int, roll_number,
             year DESC, semester DESC, subject_code, id
    LIMIT ${ACADEMIC_PAGE_SIZE} OFFSET ${offset}`;
  return { records, total, page, pages };
}

export type CompletedRecordRow = Omit<OpenRecordRow, "process"> & {
  newGrade: string | null; createdAt: Date; requestedAt: Date | null; assignedAt: Date | null; submittedAt: Date | null;
  teacherApprovedAt: Date | null; completedAt: Date | null;
};

// หน้าประวัติการอนุมัติของฝ่ายวัดผล: รายการ completed กรองแบบเดียวกับหน้ารายการคงค้าง อนุมัติล่าสุดขึ้นก่อน
// มีเฉพาะรอบที่เปิดอยู่: หลังปิดระบบงานเก็บถาวร (grade-archive.ts) ย้ายแถว completed ขึ้น Google Drive แล้วลบ
// เวลาของแต่ละขั้นส่งไปด้วย: ใช้แสดงใน popup ดูรายละเอียด
export async function getCompletedGradeRecords(
  searchParams: SearchParams,
): Promise<{ records: CompletedRecordRow[]; total: number; page: number; pages: number }> {
  const user = await getCurrentUser();
  if (user?.role !== "academic") return { records: [], total: 0, page: 1, pages: 1 };
  const sp = await searchParams;
  const where = Prisma.join([Prisma.sql`process = 'completed'`, ...academicFilters(sp)], " AND ");
  const [{ total }] = await prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM grade_records WHERE ${where}`;
  const { page, pages, offset } = pageOf(sp, total, ACADEMIC_PAGE_SIZE);
  const records = await prisma.$queryRaw<CompletedRecordRow[]>`
    SELECT id, subject_code AS "subjectCode", subject_name AS "subjectName", classroom, teachers,
           student_code AS "studentCode", student_name AS "studentName", roll_number AS "rollNumber",
           year, semester, original_grade AS "originalGrade", new_grade AS "newGrade",
           created_at AS "createdAt", requested_at AS "requestedAt", assigned_at AS "assignedAt",
           submitted_at AS "submittedAt", teacher_approved_at AS "teacherApprovedAt", completed_at AS "completedAt"
    FROM grade_records WHERE ${where}
    ORDER BY completed_at DESC NULLS LAST, subject_code, id
    LIMIT ${ACADEMIC_PAGE_SIZE} OFFSET ${offset}`;
  return { records, total, page, pages };
}

// ตัวกรองรวมเป็นเงื่อนไขเดียว (ไม่มีตัวกรอง = ทุกแถว) ใช้ได้ทั้งใน WHERE และ count(*) FILTER
function matching(filters: Prisma.Sql[]): Prisma.Sql {
  return filters.length > 0 ? Prisma.join(filters, " AND ") : Prisma.sql`TRUE`;
}

// คีย์เรียงห้องแบบตัวเลข (เติม 0 ให้ตัวเลขทุกกลุ่มยาวเท่ากัน) + ICU: ได้ลำดับเดียวกับ Intl.Collator ใน record-order.ts
// แม้ห้องรูปแบบแปลก (ไม่มี "/", เป็นตัวหนังสือ) หน้า /teacher/export จึงตรงกับไฟล์ที่ดาวน์โหลดเสมอ
const ROOM_KEY = Prisma.sql`regexp_replace(regexp_replace(classroom, '([0-9]+)', '0000000000\\1', 'g'), '0*([0-9]{10})', '\\1', 'g') COLLATE "en-x-icu"`;

export type WaitingRecordRow = Omit<OpenRecordRow, "process"> & { newGrade: string | null; teacherApprovedAt: Date | null };

// หน้ารายการรออนุมัติของฝ่ายวัดผล: รายการที่ครูส่งผลแล้ว (teacher_approved) ของทุกวิชา
// เช็ค role ซ้ำแม้หน้าอยู่ใต้ rolePage("academic"): ฟังก์ชันนี้ไม่ผูกกับหน้า (getCurrentUser cache ไว้แล้ว ไม่ query เพิ่ม)
// เรียงตามวิชา ห้อง เลขที่: ฝ่ายวัดผลไล่อนุมัติทีละวิชาทีละห้อง เท่ากันหมดให้รายการที่ส่งผลก่อนขึ้นก่อน
// all = จำนวนทั้งหมด (หัวข้อหน้า), total = จำนวนหลังกรอง (แบ่งหน้า)
export async function getWaitingApprovalRecords(
  searchParams: SearchParams,
): Promise<{ records: WaitingRecordRow[]; all: number; total: number; page: number; pages: number }> {
  const user = await getCurrentUser();
  if (user?.role !== "academic") return { records: [], all: 0, total: 0, page: 1, pages: 1 };
  const sp = await searchParams;
  const scope = Prisma.sql`process = 'teacher_approved'`;
  const match = matching(academicFilters(sp));
  const [{ all, total }] = await prisma.$queryRaw<{ all: number; total: number }[]>`
    SELECT count(*)::int AS "all", count(*) FILTER (WHERE ${match})::int AS total FROM grade_records WHERE ${scope}`;
  const { page, pages, offset } = pageOf(sp, total, ACADEMIC_PAGE_SIZE);
  const records = await prisma.$queryRaw<WaitingRecordRow[]>`
    SELECT id, subject_code AS "subjectCode", subject_name AS "subjectName", classroom, teachers,
           student_code AS "studentCode", student_name AS "studentName", roll_number AS "rollNumber",
           year, semester, original_grade AS "originalGrade", new_grade AS "newGrade",
           teacher_approved_at AS "teacherApprovedAt"
    FROM grade_records WHERE ${scope} AND ${match}
    ORDER BY subject_code COLLATE "en-x-icu", ${ROOM_KEY}, roll_number, teacher_approved_at NULLS LAST, id
    LIMIT ${ACADEMIC_PAGE_SIZE} OFFSET ${offset}`;
  return { records, all, total, page, pages };
}

// ลำดับสถานะที่ครูเห็น: งานที่ครูต้องทำก่อน (requested, submitted) อยู่บน, completed ไม่แสดงเพราะไม่คงค้างแล้ว
export const TEACHER_STATUS_ORDER: Status[] = ["requested", "submitted", "assigned", "teacher_approved", "pending"];

export type TeacherRecordRow = Omit<OpenRecordRow, "teachers"> & { newGrade: string | null; completedAt: Date | null };
type TeacherRecordPage = { records: TeacherRecordRow[]; all: number; todo: number; total: number; page: number; pages: number };

const NO_TEACHER_RECORDS: TeacherRecordPage = { records: [], all: 0, todo: 0, total: 0, page: 1, pages: 1 };

// แถวของครูที่ login อยู่: เจ้าของมาจาก session เท่านั้น (ไม่รับจาก URL) ต้องอยู่ใน scope ของทั้ง query นับและ query แถว
// teacher_ids ระบุตัวครูตอนนำเข้าแล้ว: ครูชื่อ-นามสกุลซ้ำกันไม่เห็นรายการของกันและกัน
// lead: คีย์เรียงที่มาก่อนภาคเรียน, ที่เหลือลำดับเดียวกับ compareForTeacher
async function teacherRecords(
  teacherId: string, sp: Awaited<SearchParams>, process: Prisma.Sql, filters: Prisma.Sql[], lead: Prisma.Sql,
): Promise<TeacherRecordPage> {
  const scope = Prisma.sql`teacher_ids @> ARRAY[${teacherId}]::uuid[] AND ${process}`;
  const match = matching([...filters, ...academicFilters(sp, false)]);
  const [{ all, todo, total }] = await prisma.$queryRaw<{ all: number; todo: number; total: number }[]>`
    SELECT count(*)::int AS "all", count(*) FILTER (WHERE process IN ('requested', 'submitted'))::int AS todo,
           count(*) FILTER (WHERE ${match})::int AS total
    FROM grade_records WHERE ${scope}`;
  const { page, pages, offset } = pageOf(sp, total, ACADEMIC_PAGE_SIZE);
  const records = await prisma.$queryRaw<TeacherRecordRow[]>`
    SELECT id, subject_code AS "subjectCode", subject_name AS "subjectName", classroom,
           student_code AS "studentCode", student_name AS "studentName", roll_number AS "rollNumber",
           year, semester, original_grade AS "originalGrade", new_grade AS "newGrade",
           completed_at AS "completedAt", process
    FROM grade_records WHERE ${scope} AND ${match}
    ORDER BY ${lead} year DESC, semester DESC, subject_code COLLATE "en-x-icu", ${ROOM_KEY}, roll_number, id
    LIMIT ${ACADEMIC_PAGE_SIZE} OFFSET ${offset}`;
  return { records, all, todo, total, page, pages };
}

// หน้าหลักของครู: รายการที่ยังไม่ completed เรียงตามสถานะ กรองด้วย ?status= ได้
export async function getTeacherOpenRecords(searchParams: SearchParams): Promise<TeacherRecordPage> {
  const user = await getCurrentUser();
  if (user?.role !== "teacher") return NO_TEACHER_RECORDS;
  const sp = await searchParams;
  // ค่าที่ไม่รู้จักใน URL (รวม completed) = ไม่กรอง
  const status = param(sp, "status") as Status;
  // enum ใน Postgres เรียงตามลำดับที่ประกาศ ซึ่งไม่ตรงกับที่ต้องการ จึงเรียงตามตำแหน่งใน TEACHER_STATUS_ORDER
  const order = Prisma.join(TEACHER_STATUS_ORDER.map((s) => Prisma.sql`${s}::process`));
  return teacherRecords(
    user.id, sp, Prisma.sql`process <> 'completed'`,
    TEACHER_STATUS_ORDER.includes(status) ? [Prisma.sql`process = ${status}::process`] : [],
    Prisma.sql`array_position(ARRAY[${order}], process),`,
  );
}

// ตารางตัวอย่างของหน้าส่งออกไฟล์: เงื่อนไขและลำดับเดียวกับไฟล์ที่ดาวน์โหลด (src/app/api/teacher-export/route.ts)
export async function getTeacherCompletedRecords(searchParams: SearchParams): Promise<TeacherRecordPage> {
  const user = await getCurrentUser();
  if (user?.role !== "teacher") return NO_TEACHER_RECORDS;
  return teacherRecords(user.id, await searchParams, Prisma.sql`process = 'completed'`, [], Prisma.empty);
}

// ปุ่ม "อนุมัติ" ของฝ่ายวัดผล: teacher_approved -> completed อนุมัติได้ทุกรายการ (ไม่ผูกเจ้าของ) ในช่วงเปิดระบบ
// เงื่อนไขสถานะอยู่ใน where ของคำสั่งเดียว: กดซ้ำหรือสองคนกดพร้อมกัน เปลี่ยนได้ครั้งเดียว
// grade = ผลการเรียนใหม่ที่ฝ่ายวัดผลเห็นบนหน้าจอ: ครูแก้ผลได้ระหว่างรออนุมัติ ถ้าแก้หลังหน้าโหลดจะไม่อนุมัติผลที่ไม่ได้เห็น
export async function approveGradeRecord(id: unknown, grade: unknown): Promise<{ ok: true } | Failure> {
  const user = await getCurrentUser();
  if (!user) return fail(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "academic") return fail(403, "เฉพาะฝ่ายวัดผลเท่านั้น");
  const closed = await checkSystemOpen(user.role);
  if (closed) return fail(403, closed);

  const NOT_APPROVABLE = "อนุมัติรายการนี้ไม่ได้ อาจอนุมัติไปแล้ว หรือคุณครูแก้ไขผลการเรียน กรุณาตรวจผลอีกครั้ง";
  const checked = checkId(id);
  if (typeof checked !== "string" || typeof grade !== "string") return fail(404, NOT_APPROVABLE);
  const [row] = await prisma.gradeRecord.updateManyAndReturn({
    where: { id: checked, process: "teacher_approved", newGrade: grade },
    data: { process: "completed", completedAt: new Date() },
    select: { ...GRADE_AUDIT_SELECT, newGrade: true },
  });
  if (!row) return fail(409, NOT_APPROVABLE);
  notifyStatusChange(checked, "teacher_approved", "completed");
  await audit("grade.approve", checked, row);
  return { ok: true };
}
