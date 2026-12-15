// ฟังก์ชันฝั่งเบราว์เซอร์ของ browser push และการเพิ่มลงหน้าจอโฮม: import ได้จาก client component เท่านั้น (ใช้ window/navigator)
import { savePushSubscriptionAction } from "@/src/app/notifications/actions";

// beforeinstallprompt ยังไม่อยู่ใน lib.dom ของ TypeScript (มีแค่ Chrome/Edge/Android)
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// เปิดจากไอคอนบนหน้าจอโฮม (ติดตั้งแล้ว): iOS ใช้ navigator.standalone
export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

// iPadOS 13+ บอกตัวเองว่าเป็น Mac: ดูจากจอสัมผัสเพิ่ม
export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

// เก็บ beforeinstallprompt ไว้ตั้งแต่โหลดหน้าแรก (ก่อน login): เบราว์เซอร์ยิงครั้งเดียวต่อการโหลดหน้า
// popup หลัง sign in มาเรียก prompt() ทีหลังตอนผู้ใช้กดปุ่ม (ต้องมาจากการกดเท่านั้น)
const store: { prompt: InstallPromptEvent | null } = { prompt: null };
const listeners = new Set<() => void>();

export function captureInstallPrompt(): () => void {
  const onPrompt = (e: Event): void => {
    e.preventDefault(); // ไม่ให้เบราว์เซอร์แสดงแถบติดตั้งเอง: ใช้ปุ่มใน popup แทน
    store.prompt = e as InstallPromptEvent;
    listeners.forEach((l) => l());
  };
  const onInstalled = (): void => {
    store.prompt = null;
    listeners.forEach((l) => l());
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export function canPromptInstall(): boolean {
  return store.prompt !== null;
}

export function onInstallPromptChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// แสดงหน้าต่างติดตั้งของเบราว์เซอร์: ใช้ได้ครั้งเดียวต่อ event
export async function promptInstall(): Promise<boolean> {
  const e = store.prompt;
  if (!e) return false;
  store.prompt = null;
  listeners.forEach((l) => l());
  await e.prompt();
  return (await e.userChoice).outcome === "accepted";
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  bytes.set(Array.from(raw, (c) => c.charCodeAt(0)));
  return bytes;
}

export type PushState = "granted" | "denied" | "default" | "unsupported";

export function pushState(): PushState {
  return pushSupported() ? Notification.permission : "unsupported";
}

// ขออนุญาต (ต้องเรียกจากการกดปุ่ม: Safari ไม่ให้ขอเอง) แล้ว subscribe และส่งให้ server เก็บกับบัญชีที่ login อยู่
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  await subscribeAndSave();
  return "granted";
}

// เปิดเว็บแล้ว (login อยู่) และเครื่องนี้อนุญาตไว้แล้ว: ผูก subscription กับบัญชีนี้อีกครั้ง
// เครื่องที่ใช้ร่วมกัน คนที่ login ทีหลังได้ push ของตัวเองแทนของคนก่อน, subscription หาย/หมดอายุ = สร้างใหม่ (อนุญาตแล้วไม่ต้องกด)
export async function syncPushSubscription(): Promise<void> {
  if (pushState() === "granted") await subscribeAndSave();
}

async function subscribeAndSave(): Promise<void> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) return;
  await registerServiceWorker();
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
  await savePushSubscriptionAction(sub.toJSON());
}

// เครื่องนี้ไม่ควรรับ push ของใคร (ยังไม่ login หรือ login เป็น role ที่ไม่มีการแจ้งเตือน): ยกเลิกที่ตัวเบราว์เซอร์
// แถวใน DB ไม่ต้องลบเอง: ส่งครั้งถัดไป push service ตอบ 404/410 แล้ว sendPush ลบให้
// คนที่อนุญาตไว้แล้ว login กลับมาเป็นนักเรียน/ครู กระดิ่งสมัครใหม่ให้เอง (syncPushSubscription)
export async function unsubscribePush(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  await (await reg?.pushManager.getSubscription())?.unsubscribe();
}

// ใช้ตอนออกจากระบบ: endpoint ของเครื่องนี้ (ไม่มี = ไม่เคยอนุญาต)
export async function currentPushEndpoint(): Promise<string | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription())?.endpoint ?? null;
}
