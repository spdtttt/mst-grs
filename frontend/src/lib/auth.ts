import { cookies } from "next/headers";
import type { Role } from "./domain";

export type User = { id: string; role: Role; fullName: string };

const API_URL = process.env.API_URL ?? "http://localhost:4000";

// ถาม backend ทุกครั้ง: cookie มีอยู่ไม่ได้แปลว่า session ยังไม่หมดอายุหรือยังไม่ถูก logout
export async function getCurrentUser(): Promise<User | null> {
  const session = (await cookies()).get("session")?.value;
  if (!session) return null;
  const res = await fetch(`${API_URL}/api/auth/me`, {
    headers: { cookie: `session=${session}` },
    cache: "no-store",
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`auth/me failed: ${res.status}`);
  return res.json();
}
