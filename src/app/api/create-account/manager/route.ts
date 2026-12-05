import { createManager } from "@/src/lib/accounts/create-manager";

// POST JSON { role: "manager", name_prefix, first_name, last_name, username, password } เฉพาะ admin
// ตอบ 201 { id, username, fullName } หรือ { message }
// หน้า admin/managers ใช้ Server Action (src/app/admin/managers/actions.ts) แทน
export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const result = await createManager(body);
  if (!result.ok) return Response.json({ message: result.message }, { status: result.status });
  return Response.json(result.account, { status: 201 });
}
