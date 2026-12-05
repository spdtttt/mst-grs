import { prisma } from "@/src/lib/prisma";
import { hashCitizenId, normalizeCitizenId } from "@/src/lib/crypto/citizen-id";
import { hashPassword } from "@/src/lib/crypto/password";
import { cleanThai } from "@/src/lib/accounts/parse-rows";

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;

// ข้อความเดียวทุกกรณีที่ยืนยันตัวตนไม่ผ่าน: ไม่บอกว่าเลขบัตรมีในระบบไหม หรือชื่อช่องไหนผิด
const MISMATCH = "ข้อมูลไม่ตรงกับในระบบ กรุณาตรวจสอบอีกครั้ง";

export type RegisterResult = { status: 200 | 400 | 409; message: string };

function result(status: RegisterResult["status"], message: string): RegisterResult {
  return { status, message };
}

// ครูที่นำเข้าจากไฟล์แล้วแต่ยังไม่มีรหัสผ่าน ยืนยันตัวตนด้วยเลขบัตร + คำนำหน้า + ชื่อ + นามสกุล แล้วตั้งรหัสผ่าน
// ใช้ร่วมกันทั้ง Server Action ของหน้าลงทะเบียนและ POST /api/teacher-register
// รับ unknown เพราะค่ามาจากผู้ใช้โดยตรง (Server Action ก็เป็น endpoint ที่ใครเรียกก็ได้)
export async function registerTeacher(input: unknown): Promise<RegisterResult> {
  const { citizenId, namePrefix, firstName, lastName, password } = (input ?? {}) as Record<string, unknown>;
  if (
    typeof citizenId !== "string" || typeof namePrefix !== "string" || typeof firstName !== "string" ||
    typeof lastName !== "string" || typeof password !== "string"
  )
    return result(400, "ข้อมูลไม่ครบ");
  if (password.length < MIN_PASSWORD) return result(400, `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD} ตัวอักษร`);
  // จำกัดความยาวก่อนส่งให้ scrypt: กันคนส่งข้อความยาวมากๆ ให้ server ทำงานหนัก
  if (password.length > MAX_PASSWORD) return result(400, `รหัสผ่านยาวได้ไม่เกิน ${MAX_PASSWORD} ตัวอักษร`);
  // ไม่ตรวจ check digit: เลขของครูบางคนในไฟล์นำเข้าไม่ผ่าน check digit (ดู parseTeacher)
  const id = normalizeCitizenId(citizenId, false);
  if (!id) return result(400, "เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก");

  const account = await prisma.account.findUnique({
    where: { citizenIdHash: hashCitizenId(id) },
    select: { id: true, role: true, namePrefix: true, firstName: true, lastName: true },
  });
  // เทียบหลังล้าง "เเ" และช่องว่างซ้อนแบบเดียวกับตอนนำเข้า: ครูพิมพ์ "เเ" มาก็ยังตรง
  const matches =
    account?.role === "teacher" &&
    cleanThai(namePrefix) === account.namePrefix &&
    cleanThai(firstName) === account.firstName &&
    cleanThai(lastName) === account.lastName;
  if (!account || !matches) return result(400, MISMATCH);

  // ลงทะเบียนได้ครั้งเดียว: ไม่งั้นคนที่รู้เลขบัตรกับชื่อครูจะเปลี่ยนรหัสผ่านแล้วยึดบัญชีได้
  // where password: null ทำใน UPDATE เดียว: ส่งพร้อมกันสองครั้ง สำเร็จแค่ครั้งเดียว
  const { count } = await prisma.account.updateMany({
    where: { id: account.id, password: null },
    data: { password: await hashPassword(password) },
  });
  if (count === 0) return result(409, "บัญชีนี้ลงทะเบียนแล้ว เข้าสู่ระบบด้วยรหัสผ่านที่ตั้งไว้ได้เลย");

  return result(200, "ลงทะเบียนสำเร็จ เข้าสู่ระบบได้เลย");
}
