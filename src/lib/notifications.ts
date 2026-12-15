import webpush from "web-push";
import { after } from "next/server";
import { prisma } from "@/src/lib/prisma";
import type { Status } from "@/src/lib/domain";

type RecordInfo = {
  subjectCode: string; subjectName: string; studentCode: string; studentName: string;
  teacherIds: string[]; originalGrade: string; newGrade: string | null; assignment: { id: string } | null;
};
type Message = { title: string; body: string; href: string };
type Recipients = { student?: (r: RecordInfo) => Message; teacher?: (r: RecordInfo) => Message };

const subject = (r: RecordInfo): string => `${r.subjectCode} ${r.subjectName}`;
const student = (r: RecordInfo): string => `${r.studentName} (${r.studentCode})`;
// หน้ารายละเอียดงานของนักเรียน (ไม่มีงาน = หน้ารายการ)
const assignmentPage = (r: RecordInfo): string => (r.assignment ? `/std/assignments/${r.assignment.id}` : "/std/records");

// การเปลี่ยนสถานะที่ต้องแจ้ง และใครได้รับ (นักเรียนเจ้าของรายการ / ครูผู้สอนใน teacher_ids)
// การเปลี่ยนที่ไม่อยู่ในนี้ไม่แจ้ง เช่น ครูแก้ไขงาน (assigned -> assigned) หรือแก้ผล (สถานะไม่เปลี่ยน)
const TRANSITIONS: Partial<Record<`${Status}>${Status}`, Recipients>> = {
  "pending>requested": {
    teacher: (r) => ({ title: "นักเรียนยื่นคำร้องแก้ผลการเรียน", body: `${student(r)} ${subject(r)}`, href: "/teacher/dashboard?status=requested" }),
  },
  "requested>assigned": {
    student: (r) => ({ title: "คุณครูมอบหมายงานแล้ว", body: `${subject(r)}: ดูรายละเอียดงานและกำหนดส่ง`, href: assignmentPage(r) }),
  },
  "submitted>assigned": {
    student: (r) => ({ title: "คุณครูมอบหมายงานเพิ่ม", body: `${subject(r)}: กรุณาส่งงานใหม่`, href: assignmentPage(r) }),
  },
  "assigned>submitted": {
    student: (r) => ({ title: "คุณครูได้รับงานของคุณแล้ว", body: `${subject(r)}: รอคุณครูส่งผลการเรียน`, href: "/std/dashboard" }),
  },
  "submitted>teacher_approved": {
    student: (r) => ({ title: "คุณครูส่งผลการเรียนแล้ว", body: `${subject(r)}: รอฝ่ายวัดผลตรวจสอบ`, href: "/std/dashboard" }),
  },
  "teacher_approved>completed": {
    student: (r) => ({ title: "ผลการเรียนได้รับการอนุมัติแล้ว", body: `${subject(r)}: ผลการเรียนใหม่ ${r.newGrade ?? "-"}`, href: "/std/dashboard" }),
    teacher: (r) => ({
      title: "ฝ่ายวัดผลอนุมัติผลการเรียนแล้ว",
      body: `${student(r)} ${subject(r)}: ${r.originalGrade} → ${r.newGrade ?? "-"}`,
      href: "/teacher/overview",
    }),
  },
};

// เรียกหลังเปลี่ยนสถานะสำเร็จแล้วเท่านั้น (updateMany คืน count 1) ใน Server Action / Route Handler
// งานทั้งหมดทำหลังตอบกลับ (after): ผู้ใช้ไม่ต้องรอ query เพิ่ม และการแจ้งเตือนพังไม่ทำให้การเปลี่ยนสถานะล้ม (แค่ log ไว้)
// shortcut: after เป็น best-effort (ไม่ retry) ถ้า DB หลุดตอนนั้นการแจ้งเตือนรายการนั้นหาย, ถ้าต้องการรับประกันค่อยย้ายไป Vercel Queues
// ผู้รับ: นักเรียน = บัญชี role student ที่ studentCode ตรง (นักเรียนที่ยังไม่มีบัญชีไม่ได้รับ),
// ครู = บัญชีใน teacher_ids ที่ยังเป็นครูอยู่ (array ไม่มี foreign key: บัญชีที่ลบไปแล้วถูกข้าม)
export function notifyStatusChange(recordId: string, from: Status, to: Status): void {
  const recipients = TRANSITIONS[`${from}>${to}`];
  if (recipients) after(() => createNotifications(recordId, recipients, `${from}>${to}`));
}

async function createNotifications(recordId: string, recipients: Recipients, change: string): Promise<void> {
  try {
    const record = await prisma.gradeRecord.findUnique({
      where: { id: recordId },
      select: {
        subjectCode: true, subjectName: true, studentCode: true, studentName: true, teacherIds: true,
        originalGrade: true, newGrade: true, assignment: { select: { id: true } },
      },
    });
    if (!record) return;
    const [students, teachers] = await Promise.all([
      recipients.student
        ? prisma.account.findMany({ where: { role: "student", studentCode: record.studentCode }, select: { id: true } })
        : [],
      recipients.teacher && record.teacherIds.length > 0
        ? prisma.account.findMany({
            where: { id: { in: record.teacherIds }, OR: [{ role: "teacher" }, { extraRoles: { some: { role: "teacher" } } }] },
            select: { id: true },
          })
        : [],
    ]);
    const rows = [
      ...students.map((a) => ({ accountId: a.id, role: "student" as const, ...recipients.student!(record) })),
      ...teachers.map((a) => ({ accountId: a.id, role: "teacher" as const, ...recipients.teacher!(record) })),
    ];
    if (rows.length === 0) return;
    await prisma.notification.createMany({ data: rows });
    await sendPush(rows);
  } catch (e) {
    console.error("notifyStatusChange failed", recordId, change, e);
  }
}

// browser push ไปทุกเครื่องที่ผู้รับอนุญาตไว้: ไม่มี VAPID ครบ 3 ค่า = ไม่ส่ง (กระดิ่งในเว็บยังทำงาน)
// เครื่องที่ยกเลิกสิทธิ์หรือ subscription หมดอายุ (404/410) ลบทิ้ง ส่งครั้งหน้าจะได้ไม่เสียเวลา
async function sendPush(rows: ({ accountId: string } & Message)[]): Promise<void> {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  if (!publicKey || !privateKey || !subject) return;
  const subs = await prisma.pushSubscription.findMany({
    where: { accountId: { in: rows.map((r) => r.accountId) } },
    select: { accountId: true, endpoint: true, p256dh: true, auth: true },
  });
  // timeout: push service ค้างแล้วไม่ลากงานใน after() จนหมดเวลาของ function
  const options = { vapidDetails: { subject, publicKey, privateKey }, TTL: 24 * 60 * 60, timeout: 10_000 };
  const gone: string[] = [];
  await Promise.allSettled(
    rows.flatMap((row) =>
      subs
        .filter((s) => s.accountId === row.accountId)
        .map(async (s) => {
          try {
            const payload = JSON.stringify({ title: row.title, body: row.body, href: row.href });
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
          } catch (e) {
            const status = (e as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) gone.push(s.endpoint);
            else console.error("web push failed", status, e);
          }
        }),
    ),
  );
  if (gone.length > 0) await prisma.pushSubscription.deleteMany({ where: { endpoint: { in: gone } } });
}

// ล้างการแจ้งเตือนเก่า (เรียกทุกวันจากงานเก็บถาวร): กระดิ่งแสดงแค่ 20 รายการล่าสุด ไม่ต้องเก็บไว้ตลอด
export async function deleteOldNotifications(days = 90): Promise<number> {
  const { count } = await prisma.notification.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - days * 24 * 60 * 60 * 1000) } },
  });
  return count;
}

// บริการ push ของเบราว์เซอร์หลัก: endpoint ต้องเป็น https ไปที่โดเมนเหล่านี้เท่านั้น
// server เป็นฝ่าย POST ไปที่ endpoint ที่ผู้ใช้ส่งมา: ไม่จำกัดโดเมน = ใช้ server ของเรายิงไปที่ไหนก็ได้ (SSRF)
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];

// ตรวจ PushSubscription จาก client (JSON ของ subscription.toJSON()) ก่อนเก็บ: คืน null ถ้าไม่ถูกต้อง
export function parseSubscription(input: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  const { endpoint, keys } = (input ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== "string" || endpoint.length > 1000) return null;
  const p256dh = keys?.p256dh;
  const auth = keys?.auth;
  const KEY = /^[A-Za-z0-9_-]{16,200}={0,2}$/;
  if (typeof p256dh !== "string" || typeof auth !== "string" || !KEY.test(p256dh) || !KEY.test(auth)) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || !PUSH_HOSTS.some((h) => h.test(url.hostname))) return null;
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth };
}
