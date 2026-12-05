import { getCurrentUser } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { hashPassword } from "@/src/lib/crypto/password";
import { cleanThai } from "@/src/lib/accounts/parse-rows";
import { Prisma } from "@/src/generated/prisma/client";

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
// ไม่มีช่องว่าง: หน้า login ตัดช่องว่างหัวท้ายของ username ก่อนค้นหา และช่องกรอกยาวได้ 40 ตัว
const USERNAME = /^[A-Za-z0-9._-]{3,40}$/;

function errorResponse(status: number, message: string): Response {
  return Response.json({ message }, { status });
}

// POST JSON { role: "manager", name_prefix, first_name, last_name, username, password }
// สร้างบัญชีผู้บริหาร (เข้าสู่ระบบด้วย username + password) เรียกได้เฉพาะ admin
export async function POST(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return errorResponse(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "admin") return errorResponse(403, "ไม่มีสิทธิ์สร้างบัญชีผู้บริหาร");

  const body: unknown = await request.json().catch(() => null);
  const { role, name_prefix, first_name, last_name, username, password } = (body ?? {}) as Record<string, unknown>;
  if (role !== "manager") return errorResponse(400, "role ต้องเป็น manager");
  if (
    typeof name_prefix !== "string" || typeof first_name !== "string" || typeof last_name !== "string" ||
    typeof username !== "string" || typeof password !== "string"
  )
    return errorResponse(400, "ข้อมูลไม่ครบ");

  // ล้าง "เเ" และช่องว่างซ้อนแบบเดียวกับตอนนำเข้าครู
  const namePrefix = cleanThai(name_prefix);
  const firstName = cleanThai(first_name);
  const lastName = cleanThai(last_name);
  if (!namePrefix || !firstName || !lastName) return errorResponse(400, "ข้อมูลไม่ครบ");
  if (!USERNAME.test(username))
    return errorResponse(400, "ชื่อผู้ใช้ต้องยาว 3-40 ตัว ใช้ได้เฉพาะ a-z A-Z 0-9 . _ -");
  if (password.length < MIN_PASSWORD) return errorResponse(400, `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD} ตัวอักษร`);
  // จำกัดความยาวก่อนส่งให้ scrypt: กันคนส่งข้อความยาวมากๆ ให้ server ทำงานหนัก
  if (password.length > MAX_PASSWORD) return errorResponse(400, `รหัสผ่านยาวได้ไม่เกิน ${MAX_PASSWORD} ตัวอักษร`);

  try {
    const account = await prisma.account.create({
      data: {
        role: "manager",
        fullName: `${namePrefix}${firstName} ${lastName}`,
        namePrefix,
        firstName,
        lastName,
        username,
        password: await hashPassword(password),
      },
      select: { id: true, username: true, fullName: true },
    });
    return Response.json(account, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return errorResponse(409, "ชื่อผู้ใช้นี้มีในระบบแล้ว");
    throw e;
  }
}
