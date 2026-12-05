"use server";

import { redirect } from "next/navigation";
import { signIn } from "@/src/lib/auth/sign-in";
import { deleteSession } from "@/src/lib/auth/session";
import { ROLE_LANDING } from "@/src/lib/domain";

// role กับ identifier ส่งกลับไปให้ฟอร์มเติมช่องเดิม: React ล้างฟอร์มหลัง action จบ ใส่ผิดแล้วไม่ต้องพิมพ์ใหม่ทั้งหมด
export type SignInState = { error: string | null; role?: string; identifier?: string };

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const role = formData.get("role");
  const identifier = formData.get("identifier");
  const result = await signIn(role, identifier, formData.get("password"));
  if (!result.ok) return { error: result.message, role: String(role ?? ""), identifier: String(identifier ?? "") };
  redirect(ROLE_LANDING[result.role]);
}

// ลบ cookie session: ใช้ได้ทุก role ฝั่ง client โหลดหน้า /login ใหม่เอง (ดู LogoutButton)
export async function signOutAction(): Promise<void> {
  await deleteSession();
}
