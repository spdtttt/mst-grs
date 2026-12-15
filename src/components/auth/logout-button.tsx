"use client";
import { useState, type ReactNode } from "react";
import { signOutAction } from "@/src/app/login/actions";
import { removePushSubscriptionAction } from "@/src/app/notifications/actions";
import { currentPushEndpoint } from "@/src/lib/push-client";

export default function LogoutButton({
  className = "cursor-pointer border border-gray-300 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 disabled:cursor-wait disabled:opacity-70",
  title,
  children = "ออกจากระบบ",
}: {
  className?: string;
  title?: string;
  children?: ReactNode;
}) {
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          // เลิกส่ง push ของบัญชีนี้มาที่เครื่องนี้ก่อน (ต้องทำก่อนลบ session): ลบไม่สำเร็จก็ยังออกจากระบบได้
          await removePushSubscriptionAction(await currentPushEndpoint().catch(() => null)).catch(() => undefined);
          await signOutAction();
        } catch {
          // ลบ cookie ไม่สำเร็จ (เช่น เน็ตหลุด): ไม่เปลี่ยนหน้า ให้กดใหม่ได้
          setPending(false);
          return;
        }
        // โหลดหน้าใหม่ทั้งหมด: router.replace จะคืน state ของหน้าที่เคยเปิด
        // ทำให้ฟอร์ม login ยังมีเลขบัตรของคนก่อน และหน้า dashboard ของเขายังค้างอยู่ใน memory
        window.location.replace("/login");
      }}
      title={title}
      className={className}
    >
      {children}
    </button>
  );
}
