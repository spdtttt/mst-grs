"use client";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { MdClose } from "react-icons/md";
import { DIALOG_MOTION } from "@/src/components/student/process-detail";
import { BUTTON, buttonBase } from "@/src/components/student/status";
import {
  canPromptInstall, enablePush, isIOS, isStandalone, onInstallPromptChange, promptInstall, pushState, type PushState,
} from "@/src/lib/push-client";

// cookie ที่ signInAction ตั้งไว้ (ไม่ httpOnly ให้ฝั่งนี้อ่านได้): มี = เพิ่ง sign in
export const WELCOME_COOKIE = "mst_welcome";
const noSubscribe = (): (() => void) => () => {};

// popup หลัง sign in: ชวนเพิ่มลงหน้าจอโฮม และอนุญาตการแจ้งเตือน
// แสดงครั้งเดียวต่อการ sign in (ลบ cookie ทันที) และเฉพาะเมื่อมีอะไรให้ทำ (ติดตั้งแล้วและอนุญาตแล้ว = ไม่แสดง)
// ปุ่มต้องให้ผู้ใช้กดเอง: เบราว์เซอร์ไม่ให้ขอสิทธิ์หรือติดตั้งโดยไม่มีการกด
export function NotificationPrompt(): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // ค่าของเบราว์เซอร์อ่านได้เฉพาะฝั่ง client: ค่าฝั่ง server เป็นแบบที่ไม่แสดงอะไร (dialog ปิดอยู่แล้วตอนนั้น)
  // beforeinstallprompt มาช้ากว่าหน้าโหลดได้: ปุ่มติดตั้งโผล่ตามทีหลัง (onInstallPromptChange)
  const installable = useSyncExternalStore(onInstallPromptChange, canPromptInstall, () => false);
  const ios = useSyncExternalStore(noSubscribe, isIOS, () => false);
  const runningStandalone = useSyncExternalStore(noSubscribe, isStandalone, () => true);
  const permission = useSyncExternalStore(noSubscribe, pushState, (): PushState => "unsupported");
  // ผลจากการกดปุ่มในรอบนี้ (ติดตั้งแล้ว / ผลการขอสิทธิ์) ใช้แทนค่าที่อ่านตอนเปิด
  const [installed, setInstalled] = useState(false);
  const [enabled, setEnabled] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const standalone = runningStandalone || installed;
  const push = enabled ?? permission;

  useEffect(() => {
    if (!document.cookie.split("; ").some((c) => c === `${WELCOME_COOKIE}=1`)) return;
    document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; Path=/`;
    const needsInstall = !isStandalone() && (canPromptInstall() || isIOS());
    if (needsInstall || pushState() === "default") dialog.current?.showModal();
  }, []);

  async function allow(): Promise<void> {
    setBusy(true);
    try {
      setEnabled(await enablePush());
    } catch {
      setEnabled(pushState());
    } finally {
      setBusy(false);
    }
  }

  async function install(): Promise<void> {
    if (await promptInstall()) setInstalled(true);
  }

  const step = "border-line border p-4";

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className={`text-ink m-auto w-[calc(100%-2rem)] max-w-md bg-white p-0 text-left ${DIALOG_MOTION}`}
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-medium">รับการแจ้งเตือนเมื่อสถานะเปลี่ยน</h2>
            <p className="text-secondary mt-1 text-sm">รู้ทันทีเมื่อรายการผลการเรียนที่เกี่ยวข้องกับคุณเปลี่ยนสถานะ</p>
          </div>
          <button
            type="button"
            aria-label="ปิด"
            onClick={() => dialog.current?.close()}
            className="text-secondary cursor-pointer p-1 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <MdClose className="size-5" />
          </button>
        </div>

        <div className="mt-5 grid gap-3 text-sm">
          {!standalone && (installable || ios) && (
            <section className={step}>
              <h3 className="font-medium">1. เพิ่มลงหน้าจอโฮม</h3>
              {installable ? (
                <>
                  <p className="text-secondary mt-1">เปิดเว็บได้จากไอคอนเหมือนแอป</p>
                  <button type="button" onClick={install} className={`${buttonBase} ${BUTTON.detail} mt-3`}>
                    เพิ่มลงหน้าจอโฮม
                  </button>
                </>
              ) : (
                <p className="text-secondary mt-1">
                  แตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ใน Safari แล้วเลือก &quot;เพิ่มไปยังหน้าจอโฮม&quot; จากนั้นเปิดเว็บจากไอคอนบนหน้าจอโฮม
                  แล้วเข้าสู่ระบบอีกครั้งเพื่อเปิดการแจ้งเตือน (iPhone/iPad รับการแจ้งเตือนได้เฉพาะเมื่อเปิดจากหน้าจอโฮม)
                </p>
              )}
            </section>
          )}

          <section className={step}>
            <h3 className="font-medium">{!standalone && (installable || ios) ? "2. " : ""}อนุญาตการแจ้งเตือน</h3>
            {push === "default" && (
              <>
                <p className="text-secondary mt-1">แจ้งเตือนบนเครื่องนี้แม้ไม่ได้เปิดเว็บอยู่</p>
                <button
                  type="button"
                  onClick={allow}
                  disabled={busy}
                  className={`${buttonBase} ${BUTTON.primary} mt-3 disabled:cursor-wait disabled:opacity-60`}
                >
                  {busy ? "กำลังเปิด..." : "อนุญาตการแจ้งเตือน"}
                </button>
              </>
            )}
            {push === "granted" && <p className="text-status-green mt-1">เปิดการแจ้งเตือนบนเครื่องนี้แล้ว</p>}
            {push === "denied" && (
              <p className="text-secondary mt-1">เบราว์เซอร์บล็อกการแจ้งเตือนของเว็บนี้ไว้ เปิดได้ที่การตั้งค่าเว็บไซต์ของเบราว์เซอร์</p>
            )}
            {push === "unsupported" && (
              <p className="text-secondary mt-1">
                {ios && !standalone ? "เปิดได้หลังเพิ่มลงหน้าจอโฮม" : "เบราว์เซอร์นี้ไม่รองรับ"} ระหว่างนี้ดูการแจ้งเตือนได้ที่กระดิ่งด้านบน
              </p>
            )}
          </section>
        </div>

        <div className="mt-5 flex justify-end">
          <button type="button" onClick={() => dialog.current?.close()} className={`${buttonBase} ${BUTTON.detail}`}>
            {push === "granted" ? "เสร็จสิ้น" : "ไว้ทีหลัง"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
