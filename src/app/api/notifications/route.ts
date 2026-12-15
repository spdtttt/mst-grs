import { getCurrentUser } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";

export type NotificationItem = { id: string; title: string; body: string; href: string; read: boolean; createdAt: string };
export type NotificationFeed = { unread: number; items: NotificationItem[] };

// กระดิ่งในแถบด้านบนเรียกทุก 60 วินาทีและทุกครั้งที่เปลี่ยนหน้า: ของบัญชี + role ที่ login อยู่เท่านั้น
// 20 รายการล่าสุด + จำนวนที่ยังไม่อ่านทั้งหมด (index accounts_id, role, created_at)
// ไม่เช็คช่วงเปิดระบบ: อ่านการแจ้งเตือนเก่าได้แม้ระบบปิด
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  const where = { accountId: user.id, role: user.role };
  const [unread, rows] = await Promise.all([
    prisma.notification.count({ where: { ...where, readAt: null } }),
    prisma.notification.findMany({
      where,
      select: { id: true, title: true, body: true, href: true, readAt: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  const feed: NotificationFeed = {
    unread,
    items: rows.map((n) => ({
      id: n.id, title: n.title, body: n.body, href: n.href, read: n.readAt !== null, createdAt: n.createdAt.toISOString(),
    })),
  };
  return Response.json(feed, { headers: { "Cache-Control": "private, no-store" } });
}
