import type { Metadata } from "next";
import LoginPage from "@/src/app/login/page";

// หน้าแรก (https://mst-grs.vercel.app/) คือหน้าเข้าสู่ระบบเลย ไม่ redirect: ให้ผลการค้นหาแสดง URL นี้
// login ค้างไว้แล้ว: RedirectIfSignedIn ในหน้า login ส่งต่อไปหน้าแรกของ role เหมือนเดิม
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default LoginPage;
