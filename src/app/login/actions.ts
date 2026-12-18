"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { signIn } from "@/src/lib/auth/sign-in";
import { deleteSession, getCurrentUser } from "@/src/lib/auth/session";
import { audit } from "@/src/lib/audit";
import { ROLE_LANDING } from "@/src/lib/domain";

// role กับ identifier ส่งกลับไปให้ฟอร์มเติมช่องเดิม: React ล้างฟอร์มหลัง action จบ ใส่ผิดแล้วไม่ต้องพิมพ์ใหม่ทั้งหมด
export type SignInState = { error: string | null; role?: string; identifier?: string };

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  // type ไม่การันตีตอนรันจริง: Server Action ใครยิงค่าอะไรมาก็ได้ ไม่ใช่ FormData แล้ว .get จะ throw
  if (!(formData instanceof FormData)) return { error: "ข้อมูลไม่ครบ" };
  const role = formData.get("role");
  const identifier = formData.get("identifier");
  const result = await signIn(role, identifier, formData.get("password"));
  if (!result.ok) return { error: result.message, role: String(role ?? ""), identifier: String(identifier ?? "") };
  // บอกหน้าถัดไปว่าเพิ่ง sign in: แสดง popup ชวนเพิ่มลงหน้าจอโฮม/อนุญาตการแจ้งเตือน (NotificationPrompt อ่านแล้วลบ)
  // ไม่ httpOnly เพราะฝั่ง client ต้องอ่าน, ไม่มีข้อมูลลับ, หมดอายุเองใน 5 นาที
  (await cookies()).set("mst_welcome", "1", {
    path: "/", maxAge: 300, sameSite: "lax", secure: process.env.NODE_ENV === "production",
  });
  redirect(ROLE_LANDING[result.role]);
}

// ลบ cookie session: ใช้ได้ทุก role ฝั่ง client โหลดหน้า /login ใหม่เอง (ดู LogoutButton)
export async function signOutAction(): Promise<void> {
  // บันทึกก่อนลบ session: หลังลบแล้วไม่รู้ว่าใครออก
  if (await getCurrentUser()) await audit("auth.sign_out");
  await deleteSession();
}
