"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MdNotifications } from "react-icons/md";
import type { NotificationFeed } from "@/src/app/api/notifications/route";
import { markNotificationsReadAction } from "@/src/app/notifications/actions";
import { enablePush, pushState, syncPushSubscription, type PushState } from "@/src/lib/push-client";
import { dateTime } from "@/src/components/student/status";

const POLL_MS = 60_000;
const noSubscribe = (): (() => void) => () => {};

// null = เน็ตหลุดหรือ session หมด: รอบถัดไปลองใหม่ ไม่ต้องแจ้งผู้ใช้
async function fetchFeed(): Promise<NotificationFeed | null> {
  try {
    const res = await fetch("/api/notifications", { cache: "no-store" });
    return res.ok ? ((await res.json()) as NotificationFeed) : null;
  } catch {
    return null;
  }
}

// กระดิ่งในแถบด้านบน: ดึง /api/notifications ตอนเปิด ทุกครั้งที่เปลี่ยนหน้า และทุก 60 วินาทีระหว่างที่แท็บแสดงอยู่
// เปิดกล่องแล้วถือว่าอ่านทั้งหมด, ในกล่องมีปุ่มเปิด browser push สำหรับเครื่องที่ยังไม่อนุญาต
export function NotificationBell(): React.JSX.Element {
  const pathname = usePathname();
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [open, setOpen] = useState(false);
  // สิทธิ์ของเบราว์เซอร์อ่านได้เฉพาะฝั่ง client (server = unsupported), กดเปิดแล้วใช้ผลที่ได้แทน
  const permission = useSyncExternalStore(noSubscribe, pushState, (): PushState => "unsupported");
  const [enabled, setEnabled] = useState<PushState | null>(null);
  const push = enabled ?? permission;
  const box = useRef<HTMLDivElement>(null);

  // โหลดตอนเปิดและทุกครั้งที่เปลี่ยนหน้า (pathname), ทุก 60 วินาทีระหว่างแท็บแสดงอยู่ และทันทีที่กลับมาที่แท็บนี้
  useEffect(() => {
    const run = { active: true }; // เปลี่ยนหน้าระหว่างรอ: ผลของรอบเก่ามาทีหลังห้ามทับของรอบใหม่
    const load = async (): Promise<void> => {
      const next = await fetchFeed();
      if (run.active && next) setFeed(next);
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    const onVisible = (): void => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      run.active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  useEffect(() => {
    void syncPushSubscription().catch(() => undefined);
  }, []);

  // กดนอกกล่องหรือกด Esc: ปิด
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent): void => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function toggle(): Promise<void> {
    const next = !open;
    setOpen(next);
    const shown = next && feed ? feed.items.filter((n) => !n.read).map((n) => n.id) : [];
    if (feed && shown.length > 0) {
      // แสดงจุดยังไม่อ่านไว้ในรอบที่เปิดนี้ (items ยังไม่เปลี่ยน) ตัวเลขบนกระดิ่งเหลือเฉพาะที่ยังไม่ได้เห็น (เกิน 20 รายการแรก)
      setFeed({ ...feed, unread: Math.max(0, feed.unread - shown.length) });
      await markNotificationsReadAction(shown).catch(() => undefined);
    }
  }

  const unread = feed?.unread ?? 0;

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={unread > 0 ? `การแจ้งเตือน ยังไม่อ่าน ${unread} รายการ` : "การแจ้งเตือน"}
        className="relative cursor-pointer rounded p-1 text-xl text-gray-200 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <MdNotifications />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="text-ink shadow-card border-line absolute top-full right-0 z-30 mt-3 w-80 max-w-[calc(100vw-1.5rem)] border bg-white text-left">
          <p className="border-line border-b px-4 py-3 text-sm font-medium">การแจ้งเตือน</p>
          {push === "default" && (
            <button
              type="button"
              onClick={async () => setEnabled(await enablePush().catch((): PushState => "default"))}
              className="bg-brand-soft text-brand hover:bg-brand-soft/70 w-full cursor-pointer px-4 py-2 text-left text-xs font-medium"
            >
              เปิดการแจ้งเตือนบนเครื่องนี้ (แจ้งแม้ปิดเว็บอยู่)
            </button>
          )}
          {!feed || feed.items.length === 0 ? (
            <p className="text-muted px-4 py-6 text-center text-sm">{feed ? "ยังไม่มีการแจ้งเตือน" : "กำลังโหลด..."}</p>
          ) : (
            <ul className="divide-line max-h-96 divide-y overflow-y-auto overscroll-contain">
              {feed.items.map((n) => (
                <li key={n.id}>
                  <Link href={n.href} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-gray-50">
                    <span
                      aria-hidden
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-brand"}`}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {!n.read && <span className="sr-only">ยังไม่อ่าน: </span>}
                        {n.title}
                      </span>
                      <span className="text-secondary block text-xs break-words">{n.body}</span>
                      <span className="text-muted mt-1 block text-[11px]">{dateTime.format(new Date(n.createdAt))}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
