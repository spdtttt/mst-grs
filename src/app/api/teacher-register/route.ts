import { registerTeacher } from "@/src/lib/auth/teacher-register";

// POST JSON { citizenId, namePrefix, firstName, lastName, password } ตอบ { message }
// หน้าลงทะเบียนใช้ Server Action (src/app/register/actions.ts) แทน: endpoint นี้ไว้ทดสอบด้วย curl หรือ client อื่น
export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const { status, message } = await registerTeacher(body);
  return Response.json({ message }, { status });
}
