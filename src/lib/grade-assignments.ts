import { randomUUID } from "node:crypto";
import { prisma } from "@/src/lib/prisma";
import { getCurrentUser, type User } from "@/src/lib/auth/session";
import type { Status } from "@/src/lib/domain";
import { checkId, fail, type Failure } from "@/src/lib/accounts/managers";
import { checkSystemOpen } from "@/src/lib/open-period";
import { MAX_FILES, MAX_FILE_SIZE, fileType } from "@/src/lib/attachments";
import { deleteObjects, objectSize, presignUpload } from "@/src/lib/r2";
import type { Prisma } from "@/src/generated/prisma/client";
import { notifyStatusChange } from "@/src/lib/notifications";
import { audit, GRADE_AUDIT_SELECT } from "@/src/lib/audit";

// ครูมอบหมายงาน: requested -> assigned (งานแรก) และ submitted -> assigned ("มอบหมายงานเพิ่ม" = แก้งานเดิม ให้นักเรียนส่งใหม่)
// assigned -> assigned ("แก้ไขงาน"): แก้งานที่มอบหมายไว้ระหว่างรอนักเรียนส่ง
// ทุกฟังก์ชันเช็คสิทธิ์เอง: Server Action ก็เป็น endpoint ที่ใครเรียกก็ได้
export const ASSIGNABLE: Status[] = ["requested", "submitted", "assigned"];
const MAX_DETAILS = 5000;
const MAX_NAME = 200;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// ค่าจาก <input type="datetime-local"> ตีความเป็นเวลาไทย
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export type UploadTicket = { key: string; url: string; type: string };
export type NewFile = { key: string; name: string; size: number; type: string };

// รายการที่ครูคนนี้มอบหมายงานได้ตอนนี้: เป็นครูผู้สอนของรายการ (teacher_ids) และสถานะยังมอบหมายได้
// from: สถานะตอนครูเปิดฟอร์ม (ส่งมาตอนบันทึก) ต้องยังเป็นค่านั้นอยู่ ไม่งั้นครูอีกคน/อีกแท็บทำขั้นอื่นไปแล้ว
// (เช่น เปิดแก้ไขงานค้างไว้แล้วมีคนยืนยันรับงาน: บันทึกต้องไม่ดึงสถานะกลับ, มอบหมายพร้อมกันสองคน: คนที่สองต้องไม่ทับงานคนแรก)
export function assignableWhere(id: string, teacherId: string, from?: Status): Prisma.GradeRecordWhereInput {
  return { id, teacherIds: { has: teacherId }, process: from ?? { in: ASSIGNABLE } };
}

// ค่า from จาก client: ต้องเป็นสถานะที่มอบหมายได้เท่านั้น
function checkFrom(from: unknown): Status | null {
  return ASSIGNABLE.find((s) => s === from) ?? null;
}

// ใช้ร่วมกับปุ่มยืนยันรับงาน/ส่งผลของครู (grade-records.ts)
export async function requireTeacher(): Promise<User | Failure> {
  const user = await getCurrentUser();
  if (!user) return fail(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "teacher") return fail(403, "เฉพาะคุณครูผู้สอนเท่านั้น");
  const closed = await checkSystemOpen(user.role);
  return closed ? fail(403, closed) : user;
}

const NOT_ASSIGNABLE = "มอบหมายงานรายการนี้ไม่ได้ อาจมอบหมายไปแล้วหรือสถานะเปลี่ยน กรุณาโหลดหน้าใหม่";

// ขั้นที่ 1: ตรวจไฟล์ที่ครูเลือก แล้วออกลิงก์ให้เบราว์เซอร์อัปโหลดตรงไป R2 (ไม่ผ่าน server: ไม่ติดลิมิต 4.5 MB ของ Vercel)
// key เป็น uuid ใต้โฟลเดอร์ของรายการ: ชื่อไฟล์จริงเก็บใน DB อย่างเดียว
// shortcut: ไฟล์ที่อัปโหลดแล้วแต่ครูไม่กดบันทึก (ปิดหน้าไปก่อน) ค้างใน bucket ถ้าเยอะค่อยตั้ง lifecycle หรืองานลบไฟล์ที่ไม่มีใน DB
export async function prepareUploads(
  recordId: unknown, files: unknown, expected: unknown,
): Promise<{ ok: true; tickets: UploadTicket[] } | Failure> {
  const user = await requireTeacher();
  if ("ok" in user) return user;
  const id = checkId(recordId);
  const from = checkFrom(expected);
  if (typeof id !== "string" || !from) return fail(404, NOT_ASSIGNABLE);
  if (!Array.isArray(files) || files.length === 0 || files.length > MAX_FILES) return fail(400, `แนบไฟล์ได้ไม่เกิน ${MAX_FILES} ไฟล์`);

  const checked: { size: number; type: string }[] = [];
  for (const f of files as unknown[]) {
    const { name, size } = (f ?? {}) as { name?: unknown; size?: unknown };
    if (typeof name !== "string" || !name.trim() || name.length > MAX_NAME) return fail(400, "ชื่อไฟล์ไม่ถูกต้อง");
    if (!Number.isInteger(size) || (size as number) < 0 || (size as number) > MAX_FILE_SIZE) return fail(400, `ไฟล์ ${name} ใหญ่เกิน 10 MB`);
    const type = fileType(name);
    if (!type) return fail(400, `ไม่รับไฟล์ชนิดนี้: ${name}`);
    checked.push({ size: size as number, type });
  }
  if ((await prisma.gradeRecord.count({ where: assignableWhere(id, user.id, from) })) !== 1) return fail(409, NOT_ASSIGNABLE);

  const tickets = await Promise.all(
    checked.map(async ({ size, type }) => {
      const key = `assignments/${id}/${randomUUID()}`;
      return { key, type, url: await presignUpload(key, size, type) };
    }),
  );
  return { ok: true, tickets };
}

// ขั้นที่ 2: บันทึกงาน + รายชื่อไฟล์ แล้วเปลี่ยนสถานะเป็น assigned
// input: details, dueAt ("YYYY-MM-DDTHH:mm" เวลาไทย), keepFileIds (ไฟล์เดิมที่ยังเก็บไว้), newFiles (ที่อัปโหลดจากขั้นที่ 1)
// from: สถานะตอนเปิดฟอร์ม (requested = มอบหมายงาน, submitted = มอบหมายงานเพิ่ม, assigned = แก้ไขงาน)
// version: updatedAt ของงานตอนเปิดฟอร์ม (ISO) ใช้ตอนแก้ไขงาน: สถานะไม่เปลี่ยน from อย่างเดียวจึงกันการบันทึกทับกันไม่ได้
export async function saveAssignment(recordId: unknown, input: unknown): Promise<{ ok: true } | Failure> {
  const user = await requireTeacher();
  if ("ok" in user) return user;
  const raw = (input ?? {}) as {
    details?: unknown; dueAt?: unknown; keepFileIds?: unknown; newFiles?: unknown; from?: unknown; version?: unknown;
  };
  const id = checkId(recordId);
  const from = checkFrom(raw.from);
  if (typeof id !== "string" || !from) return fail(404, NOT_ASSIGNABLE);
  const details = typeof raw.details === "string" ? raw.details.trim() : "";
  if (!details) return fail(400, "กรุณากรอกรายละเอียดงาน");
  if (details.length > MAX_DETAILS) return fail(400, `รายละเอียดงานยาวได้ไม่เกิน ${MAX_DETAILS} ตัวอักษร`);
  if (typeof raw.dueAt !== "string" || !LOCAL_DATE_TIME.test(raw.dueAt)) return fail(400, "กรุณาเลือกวันเวลาที่กำหนดส่ง");
  const dueAt = new Date(`${raw.dueAt}:00+07:00`);
  // วันที่ไม่มีจริง (เช่น 2026-02-30) Date เลื่อนเป็นวันถัดไปเงียบๆ: แปลงกลับเป็นเวลาไทยแล้วต้องได้ค่าเดิม
  const roundTrip = Number.isNaN(dueAt.getTime()) ? "" : new Date(dueAt.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
  if (roundTrip !== raw.dueAt) return fail(400, "วันเวลาที่กำหนดส่งไม่ถูกต้อง");
  if (dueAt.getTime() <= Date.now()) return fail(400, "กำหนดส่งต้องเป็นเวลาในอนาคต");

  const keepFileIds = Array.isArray(raw.keepFileIds) ? raw.keepFileIds.filter((k): k is string => typeof k === "string") : [];
  const keyPattern = new RegExp(`^assignments/${id}/${UUID}$`);
  const newFiles: NewFile[] = [];
  for (const f of Array.isArray(raw.newFiles) ? (raw.newFiles as unknown[]) : []) {
    const { key, name, size } = (f ?? {}) as { key?: unknown; name?: unknown; size?: unknown };
    // key ต้องเป็นของรายการนี้ (ออกให้ในขั้นที่ 1): กันอ้าง object ของรายการอื่น
    if (typeof key !== "string" || !keyPattern.test(key)) return fail(400, "ไฟล์แนบไม่ถูกต้อง กรุณาเลือกไฟล์ใหม่");
    if (typeof name !== "string" || !name.trim() || name.length > MAX_NAME) return fail(400, "ชื่อไฟล์ไม่ถูกต้อง");
    const type = fileType(name);
    if (!type || !Number.isInteger(size) || (size as number) < 0 || (size as number) > MAX_FILE_SIZE) {
      return fail(400, `ไฟล์ ${name} ไม่ถูกต้อง`);
    }
    if (newFiles.some((n) => n.key === key)) return fail(400, "ไฟล์แนบซ้ำกัน กรุณาเลือกไฟล์ใหม่");
    newFiles.push({ key, name: name.trim(), size: size as number, type });
  }

  const record = await prisma.gradeRecord.findFirst({
    where: assignableWhere(id, user.id, from),
    select: { teacherIds: true, ...GRADE_AUDIT_SELECT },
  });
  if (!record) return fail(409, NOT_ASSIGNABLE);

  // เบราว์เซอร์อัปโหลดเสร็จจริงและขนาดตรงกับที่ขอ (ลิงก์เซ็นขนาดไว้แล้ว เช็คซ้ำกันกรณีอัปโหลดไม่จบ)
  const sizes = await Promise.all(newFiles.map((f) => objectSize(f.key)));
  if (sizes.some((s, i) => s !== newFiles[i].size)) return fail(400, "อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่");

  const now = new Date();
  const TOO_MANY = fail(400, `แนบไฟล์ได้ไม่เกิน ${MAX_FILES} ไฟล์`);
  const ALREADY_ATTACHED = fail(400, "ไฟล์แนบซ้ำกับไฟล์เดิม กรุณาเลือกไฟล์ใหม่");
  const STALE = fail(409, "มีการแก้ไขงานนี้ไปก่อนแล้ว กรุณาโหลดหน้าใหม่แล้วแก้อีกครั้ง");
  // คืน key ของไฟล์ที่เอาออก (ลบจาก R2 หลัง commit) หรือ Failure; throw ใน transaction เพื่อ rollback ทุกอย่างที่ทำไปแล้ว
  const saved = await prisma.$transaction(async (tx): Promise<string[] | Failure> => {
    // เงื่อนไขสิทธิ์และสถานะ (from) ซ้ำใน where: ครูสองคนกดพร้อมกันหรือสถานะเปลี่ยนระหว่างนี้ เปลี่ยนได้ครั้งเดียว
    // แก้ไขงาน (from = assigned): update ที่ไม่เปลี่ยนค่าแค่ล็อกแถว assignedAt คงเวลามอบหมายครั้งแรกที่นักเรียนเห็นในขั้นตอน
    // submittedAt ล้างทิ้ง: มอบหมายงานเพิ่มแล้วนักเรียนต้องส่งใหม่
    const { count } = await tx.gradeRecord.updateMany({
      where: assignableWhere(id, user.id, from),
      data: from === "assigned" ? { process: "assigned" } : { process: "assigned", assignedAt: now, submittedAt: null },
    });
    if (count !== 1) return fail(409, NOT_ASSIGNABLE);
    // แก้ไขงาน: ครูอีกคน/อีกแท็บบันทึกไปหลังเปิดฟอร์มนี้ (updatedAt เปลี่ยน) ห้ามทับ ไม่งั้นไฟล์ที่เขาเพิ่งแนบจะไม่อยู่ใน keepFileIds และถูกลบ
    // อ่านหลัง updateMany (แถวถูกล็อกแล้ว): สองคนกดพร้อมกัน คนที่สองรอจนคนแรก commit แล้วเห็น updatedAt ใหม่
    // @updatedAt ของ Prisma เก็บละเอียดระดับ ms เท่ากับ Date ของ JS: เทียบ getTime() ตรงๆ ได้
    if (from === "assigned") {
      const current = await tx.gradeAssignment.findUnique({ where: { gradeRecordId: id }, select: { updatedAt: true } });
      if (!current || typeof raw.version !== "string" || current.updatedAt.getTime() !== Date.parse(raw.version)) throw STALE;
    }
    // ไฟล์เดิมอ่านหลัง updateMany (แถว grade_records ถูกล็อกแล้ว): คำขอที่ค้างมานานไม่ใช้รายการไฟล์ที่ล้าสมัย
    const existing = await tx.gradeAssignmentFile.findMany({
      where: { assignment: { gradeRecordId: id } },
      select: { id: true, key: true },
    });
    const removed = existing.filter((f) => !keepFileIds.includes(f.id));
    if (existing.length - removed.length + newFiles.length > MAX_FILES) throw TOO_MANY;
    // key ที่มีแถวอยู่แล้ว: ถ้าเอาแถวเดิมออกด้วย หลัง commit จะลบ object ที่แถวใหม่ยังใช้อยู่
    if (newFiles.some((n) => existing.some((e) => e.key === n.key))) throw ALREADY_ATTACHED;
    const assignment = await tx.gradeAssignment.upsert({
      where: { gradeRecordId: id },
      create: { gradeRecordId: id, teacherIds: record.teacherIds, details, dueAt },
      update: { teacherIds: record.teacherIds, details, dueAt },
      select: { id: true },
    });
    if (removed.length > 0) await tx.gradeAssignmentFile.deleteMany({ where: { id: { in: removed.map((f) => f.id) } } });
    if (newFiles.length > 0) await tx.gradeAssignmentFile.createMany({ data: newFiles.map((f) => ({ ...f, assignmentId: assignment.id })) });
    return removed.map((f) => f.key);
  }).catch((e: unknown): Failure => {
    if (e === TOO_MANY) return TOO_MANY;
    if (e === ALREADY_ATTACHED) return ALREADY_ATTACHED;
    if (e === STALE) return STALE;
    throw e;
  });
  if (!Array.isArray(saved)) return saved;
  // ลบ object หลัง commit: ถ้า transaction ล้ม ไฟล์เดิมยังอยู่ครบ
  await deleteObjects(saved);
  // แก้ไขงาน (assigned -> assigned) ไม่มีในรายการที่แจ้งเตือน: notifyStatusChange ข้ามเอง
  notifyStatusChange(id, from, "assigned");
  const { studentCode, subjectCode, year, semester } = record;
  await audit("grade.assign", id, { studentCode, subjectCode, year, semester, edit: from === "assigned", files: newFiles.length, removedFiles: saved.length });
  return { ok: true };
}
