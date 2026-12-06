"use client";
import { Fragment } from "react";
import { useRouter } from "next/navigation";

// cacheComponents ซ่อนหน้าเก่าไว้ด้วย <Activity> แทนการ unmount: state (ข้อความสำเร็จ, ค่าที่กรอก, แถวที่เปิดแก้ไข) ค้างอยู่
// พอกลับมาจากเมนู sidebar. key = bfcacheId ทำให้หน้าเริ่มใหม่ทุกครั้งที่เข้าผ่านลิงก์/router.push
// แต่ยังคง state ตอนกด back/forward ของเบราว์เซอร์ และตอน router.refresh() หลัง Server Action
// ต้องอยู่ใน segment ของ page (ไม่ใช่ layout): bfcacheId ผูกกับ segment ที่เรียก useRouter
export function ResetOnNavigate({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
