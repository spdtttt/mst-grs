import { signIn } from "@/src/lib/auth/sign-in";
import { ROLE_HOME } from "@/src/lib/domain";

// POST JSON { role, identifier, password } ตอบ { role, redirect } และตั้ง cookie session
// หน้า login ใช้ Server Action (src/app/login/actions.ts) แทน: endpoint นี้ไว้ทดสอบด้วย curl หรือ client อื่น
export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const { role, identifier, password } = (body ?? {}) as Record<string, unknown>;
  const result = await signIn(role, identifier, password);
  if (!result.ok) return Response.json({ message: result.message }, { status: result.status });
  return Response.json({ role: result.role, redirect: ROLE_HOME[result.role] });
}
