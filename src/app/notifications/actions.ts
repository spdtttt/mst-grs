"use server";

import { getCurrentUser } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { parseSubscription } from "@/src/lib/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// เปิดกล่องกระดิ่ง: อ่านแล้วเฉพาะรายการที่แสดงในกล่อง (id ที่ส่งมา) ไม่รวมรายการที่เข้ามาหลังโหลดหรือเกิน 20 รายการแรก
// where มีบัญชี + role ที่ login อยู่: ส่ง id ของคนอื่นมาก็แก้ไม่ได้
export async function markNotificationsReadAction(ids: unknown): Promise<void> {
  const user = await getCurrentUser();
  if (!user || !Array.isArray(ids) || ids.length === 0 || ids.length > 50) return;
  if (!ids.every((id) => typeof id === "string" && UUID.test(id))) return;
  await prisma.notification.updateMany({
    where: { id: { in: ids as string[] }, accountId: user.id, role: user.role, readAt: null },
    data: { readAt: new Date() },
  });
}

// เครื่องต่อบัญชีที่รับ push ได้: กันบัญชีเดียวสร้างแถวเป็นพัน (server จะยิง push ออกไปทุกแถวทุกครั้งที่มีแจ้งเตือน)
const MAX_DEVICES = 10;

// เก็บเครื่องที่อนุญาต push ให้บัญชีที่ login อยู่: endpoint เดิม (คนอื่นเคย login เครื่องนี้) ย้ายมาเป็นของบัญชีนี้
export async function savePushSubscriptionAction(input: unknown): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  const sub = parseSubscription(input);
  if (!user || !sub) return { ok: false };
  // createdAt = เวลาที่ผูกกับบัญชีนี้ล่าสุด: เครื่องที่ใช้อยู่ไม่ถูกนับเป็นเครื่องเก่า
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { accountId: user.id, ...sub },
    update: { accountId: user.id, p256dh: sub.p256dh, auth: sub.auth, createdAt: new Date() },
  });
  // เกินจำนวน: ลบเครื่องที่ผูกไว้นานที่สุดทิ้ง
  const stale = await prisma.pushSubscription.findMany({
    where: { accountId: user.id },
    orderBy: { createdAt: "desc" },
    skip: MAX_DEVICES,
    select: { id: true },
  });
  if (stale.length > 0) await prisma.pushSubscription.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
  return { ok: true };
}

// ออกจากระบบ: เลิกส่ง push ของบัญชีนี้มาที่เครื่องนี้ (เครื่องที่ใช้ร่วมกัน คนถัดไปจะไม่เห็นการแจ้งเตือนของคนก่อน)
// ลบเฉพาะแถวของบัญชีที่ login อยู่: ส่ง endpoint ของคนอื่นมาก็ลบไม่ได้
export async function removePushSubscriptionAction(endpoint: unknown): Promise<void> {
  const user = await getCurrentUser();
  if (!user || typeof endpoint !== "string") return;
  await prisma.pushSubscription.deleteMany({ where: { endpoint, accountId: user.id } });
}
