import { getCurrentUser } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { hashPassword } from "@/src/lib/crypto/password";
import { cleanThai } from "@/src/lib/accounts/parse-rows";
import { Prisma } from "@/src/generated/prisma/client";

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
// ไม่มีช่องว่าง: หน้า login ตัดช่องว่างหัวท้ายของ username ก่อนค้นหา และช่องกรอกยาวได้ 40 ตัว
const USERNAME = /^[A-Za-z0-9._-]{3,40}$/;

export type ManagerAccount = { id: string; username: string | null; fullName: string };

export type CreateManagerResult =
  | { ok: true; account: ManagerAccount }
  | { ok: false; status: 400 | 401 | 403 | 409; message: string };

function fail(status: 400 | 401 | 403 | 409, message: string): CreateManagerResult {
  return { ok: false, status, message };
}

// สร้างบัญชีผู้บริหาร (เข้าสู่ระบบด้วย username + password) เรียกได้เฉพาะ admin
// ใช้ร่วมกันทั้ง POST /api/create-account/manager และ Server Action ของหน้า admin/managers
// เช็คสิทธิ์ในนี้: Server Action ก็เป็น endpoint ที่ใครเรียกก็ได้
// รับ unknown เพราะค่ามาจากผู้ใช้โดยตรง: { role: "manager", name_prefix, first_name, last_name, username, password }
export async function createManager(input: unknown): Promise<CreateManagerResult> {
  const user = await getCurrentUser();
  if (!user) return fail(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "admin") return fail(403, "ไม่มีสิทธิ์สร้างบัญชีผู้บริหาร");

  const { role, name_prefix, first_name, last_name, username, password } = (input ?? {}) as Record<string, unknown>;
  if (role !== "manager") return fail(400, "role ต้องเป็น manager");
  if (
    typeof name_prefix !== "string" || typeof first_name !== "string" || typeof last_name !== "string" ||
    typeof username !== "string" || typeof password !== "string"
  )
    return fail(400, "ข้อมูลไม่ครบ");

  // ล้าง "เเ" และช่องว่างซ้อนแบบเดียวกับตอนนำเข้าครู
  const namePrefix = cleanThai(name_prefix);
  const firstName = cleanThai(first_name);
  const lastName = cleanThai(last_name);
  if (!namePrefix || !firstName || !lastName) return fail(400, "ข้อมูลไม่ครบ");
  if (!USERNAME.test(username)) return fail(400, "ชื่อผู้ใช้ต้องยาว 3-40 ตัว ใช้ได้เฉพาะ a-z A-Z 0-9 . _ -");
  if (password.length < MIN_PASSWORD) return fail(400, `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD} ตัวอักษร`);
  // จำกัดความยาวก่อนส่งให้ scrypt: กันคนส่งข้อความยาวมากๆ ให้ server ทำงานหนัก
  if (password.length > MAX_PASSWORD) return fail(400, `รหัสผ่านยาวได้ไม่เกิน ${MAX_PASSWORD} ตัวอักษร`);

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
    return { ok: true, account };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return fail(409, "ชื่อผู้ใช้นี้มีในระบบแล้ว");
    throw e;
  }
}
