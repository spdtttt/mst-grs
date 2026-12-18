import { prisma } from "@/src/lib/prisma";
import { fail, requireAdmin, type Failure } from "@/src/lib/accounts/managers";
import type { Role } from "@/src/lib/domain";
import { audit } from "@/src/lib/audit";

// วันที่รูป YYYY-MM-DD เทียบด้วย string ได้ตรงๆ (นับตามวันของประเทศไทย รวมวันแรกและวันสุดท้าย)
export type OpenPeriod = { openDate: string; closeDate: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
// กันพิมพ์ปี พ.ศ. (2569) ลงช่อง ค.ศ.: ปี พ.ศ. จะเกินช่วงนี้ ช่วงเปิดระบบกลายเป็น "เปิดอีก 500 ปี"
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

export async function getOpenPeriod(): Promise<OpenPeriod | null> {
  const row = await prisma.systemSetting.findUnique({ where: { id: 1 } });
  if (!row) return null;
  return { openDate: row.openDate.toISOString().slice(0, 10), closeDate: row.closeDate.toISOString().slice(0, 10) };
}

// วันนี้ตามเวลาไทย: server บน Vercel เป็น UTC ถ้าใช้เวลา server ตรงๆ 00:00-06:59 น. ของไทยจะนับเป็นเมื่อวาน
export function bangkokToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);
}

// "2026-12-09" -> "9 ธันวาคม 2569"
export function formatThaiDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("th-TH", { dateStyle: "long", timeZone: "UTC" });
}

// null = เปิดอยู่ ไม่งั้นข้อความที่แสดงให้ผู้ใช้ (ยังไม่ตั้งวันที่ถือว่าปิด)
export function closedMessage(period: OpenPeriod | null, today: string): string | null {
  if (!period) return "ระบบยังไม่เปิดให้ใช้งาน";
  if (today >= period.openDate && today <= period.closeDate) return null;
  const range = `${formatThaiDate(period.openDate)} ถึง ${formatThaiDate(period.closeDate)}`;
  return today < period.openDate
    ? `ระบบจะเปิดให้ใช้งานวันที่ ${range}`
    : `ระบบปิดแล้ว (เปิดให้ใช้งานวันที่ ${range})`;
}

// null = ใช้งานได้ admin ใช้ได้ตลอดจึงไม่ต้อง query
// ต้องเรียกใน Server Action / Route Handler ของทุก role ที่ไม่ใช่ admin ด้วย: login ได้แม้ระบบปิด session จึงมีอยู่เสมอ
// new Date() อยู่หลัง query DB ตามที่ cacheComponents กำหนด (ไม่อ่านเวลาก่อนข้อมูลที่ไม่ได้ cache)
export async function checkSystemOpen(role: Role): Promise<string | null> {
  if (role === "admin") return null;
  const period = await getOpenPeriod();
  return closedMessage(period, bangkokToday());
}

// ตรวจว่าเป็นวันที่จริง: Date รับ 2026-02-30 แล้วเลื่อนเป็น 2 มีนาคม จึงต้องแปลงกลับมาเทียบ
function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !DATE.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  const year = date.getUTCFullYear();
  return year >= MIN_YEAR && year <= MAX_YEAR ? date : null;
}

// { openDate, closeDate } รูป YYYY-MM-DD: เรียกได้เฉพาะ admin
// ตั้งวันที่ในอดีตได้: admin ปิดระบบทันทีได้โดยตั้งวันสุดท้ายเป็นเมื่อวาน
export async function saveOpenPeriod(input: unknown): Promise<{ ok: true } | Failure> {
  const denied = await requireAdmin("ตั้งค่าระบบ");
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const openDate = parseDate(fields.openDate);
  const closeDate = parseDate(fields.closeDate);
  if (!openDate || !closeDate) return fail(400, `วันที่ไม่ถูกต้อง (ใช้ปี ค.ศ. ${MIN_YEAR}-${MAX_YEAR})`);
  if (closeDate < openDate) return fail(400, "วันสุดท้ายต้องไม่ก่อนวันที่เปิดระบบ");

  await prisma.systemSetting.upsert({
    where: { id: 1 },
    create: { id: 1, openDate, closeDate },
    update: { openDate, closeDate },
  });
  await audit("setting.open_period", null, { openDate: fields.openDate as string, closeDate: fields.closeDate as string });
  return { ok: true };
}
