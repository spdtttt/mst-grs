"use client";
import { useEffect } from "react";
import { captureInstallPrompt, registerServiceWorker, unsubscribePush } from "@/src/lib/push-client";

// อยู่ใน root layout (ทุกหน้ารวม /login): จับ beforeinstallprompt ตั้งแต่โหลดหน้าแรก ไว้ให้ popup หลัง sign in ใช้
// และลงทะเบียน service worker ล่วงหน้า (Chrome ต้องมีก่อนถึงจะเสนอติดตั้งแอป, push ใช้ตัวเดียวกัน)
export function PwaSetup(): null {
  useEffect(() => {
    const stop = captureInstallPrompt();
    void registerServiceWorker();
    return stop;
  }, []);
  return null;
}

// ใส่ในหน้าที่เครื่องนี้ไม่ควรรับ push ของใคร: หน้า login และ role ที่ไม่มีกระดิ่ง
// เครื่องที่ใช้ร่วมกัน (คอมพิวเตอร์โรงเรียน): คนก่อนปิดแท็บโดยไม่ออกจากระบบ ผลการเรียนของเขาจะไม่เด้งบนจอคนถัดไป
export function StopPushOnThisDevice(): null {
  useEffect(() => {
    void unsubscribePush().catch(() => undefined);
  }, []);
  return null;
}
