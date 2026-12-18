import { getCurrentUser, revokeSessions } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { hashPassword } from "@/src/lib/crypto/password";
import { cleanThai } from "@/src/lib/accounts/parse-rows";
import { Prisma } from "@/src/generated/prisma/client";
import { decryptCitizenId } from "@/src/lib/crypto/citizen-id";
import { audit } from "@/src/lib/audit";

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
// ไม่มีช่องว่าง: หน้า login ตัดช่องว่างหัวท้ายของ username ก่อนค้นหา และช่องกรอกยาวได้ 40 ตัว
const USERNAME = /^[A-Za-z0-9._-]{3,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ManagerAccount = { id: string; username: string | null; fullName: string };

type Status = 400 | 401 | 403 | 404 | 409;
export type Failure = { ok: false; status: Status; message: string };

export type CreateManagerResult = { ok: true; account: ManagerAccount } | Failure;
export type ManagerResult = { ok: true } | Failure;

export function fail(status: Status, message: string): Failure {
  return { ok: false, status, message };
}

// ทุกฟังก์ชันในไฟล์นี้เช็คสิทธิ์เอง: Server Action ก็เป็น endpoint ที่ใครเรียกก็ได้
// what: ใช้ร่วมกับ students.ts ("จัดการบัญชีนักเรียน")
export async function requireAdmin(what = "จัดการบัญชีผู้บริหาร"): Promise<Failure | null> {
  const user = await getCurrentUser();
  if (!user) return fail(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "admin") return fail(403, `ไม่มีสิทธิ์${what}`);
  return null;
}

export function checkPassword(password: unknown): Failure | string {
  if (typeof password !== "string") return fail(400, "ข้อมูลไม่ครบ");
  if (password.length < MIN_PASSWORD) return fail(400, `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD} ตัวอักษร`);
  // จำกัดความยาวก่อนส่งให้ scrypt: กันคนส่งข้อความยาวมากๆ ให้ server ทำงานหนัก
  if (password.length > MAX_PASSWORD) return fail(400, `รหัสผ่านยาวได้ไม่เกิน ${MAX_PASSWORD} ตัวอักษร`);
  return password;
}

type Profile = { namePrefix: string; firstName: string; lastName: string; fullName: string; username: string };

// ชื่อและ username: ใช้ทั้งตอนสร้างและตอนแก้ไข
function checkProfile(input: Record<string, unknown>): Failure | Profile {
  const { name_prefix, first_name, last_name, username } = input;
  if (
    typeof name_prefix !== "string" || typeof first_name !== "string" || typeof last_name !== "string" ||
    typeof username !== "string"
  )
    return fail(400, "ข้อมูลไม่ครบ");
  // ล้าง "เเ" และช่องว่างซ้อนแบบเดียวกับตอนนำเข้าครู
  const namePrefix = cleanThai(name_prefix);
  const firstName = cleanThai(first_name);
  const lastName = cleanThai(last_name);
  if (!namePrefix || !firstName || !lastName) return fail(400, "ข้อมูลไม่ครบ");
  if (!USERNAME.test(username)) return fail(400, "ชื่อผู้ใช้ต้องยาว 3-40 ตัว ใช้ได้เฉพาะ a-z A-Z 0-9 . _ -");
  return { namePrefix, firstName, lastName, fullName: `${namePrefix}${firstName} ${lastName}`, username };
}

// id มาจาก client: ต้องเป็น uuid (คอลัมน์เป็น @db.Uuid ส่งค่าอื่นไป Prisma จะ error)
export function checkId(id: unknown): Failure | string {
  return typeof id === "string" && UUID.test(id) ? id : fail(400, "ไม่พบบัญชีที่เลือก");
}

const NOT_FOUND = "ไม่พบบัญชีผู้บริหารนี้ อาจถูกลบไปแล้ว";
const DUPLICATE = "ชื่อผู้ใช้นี้มีในระบบแล้ว";

export function isDuplicate(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

// ใช้กับ .catch ของ delete: ไม่เจอแถว (P2025) = null, error อื่นโยนต่อ
// ใช้ delete แทน deleteMany ตอนลบบัญชี/รายการ: ได้ชื่อของแถวที่ลบไว้บันทึกใน audit_logs (ลบแล้วหาชื่อไม่ได้อีก)
export function nullIfNotFound(e: unknown): null {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return null;
  throw e;
}

// สร้างบัญชีผู้บริหาร (เข้าสู่ระบบด้วย username + password) เรียกได้เฉพาะ admin
// เรียกจาก Server Action ของหน้า admin/managers
// รับ unknown เพราะค่ามาจากผู้ใช้โดยตรง: { name_prefix, first_name, last_name, username, password }
export async function createManager(input: unknown): Promise<CreateManagerResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const profile = checkProfile(fields);
  if ("ok" in profile) return profile;
  const password = checkPassword(fields.password);
  if (typeof password !== "string") return password;

  try {
    const account = await prisma.account.create({
      data: { role: "manager", ...profile, password: await hashPassword(password) },
      select: { id: true, username: true, fullName: true },
    });
    await audit("account.create", account.id, { role: "manager", fullName: account.fullName });
    return { ok: true, account };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// ทุก UPDATE/DELETE มี role: "manager" ใน where: ส่ง id ของบัญชี role อื่นมา (นักเรียน, admin) จะไม่โดนแตะ
// { id, name_prefix, first_name, last_name, username }
export async function updateManager(input: unknown): Promise<ManagerResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const id = checkId(fields.id);
  if (typeof id !== "string") return id;
  const profile = checkProfile(fields);
  if ("ok" in profile) return profile;

  try {
    const { count } = await prisma.account.updateMany({ where: { id, role: "manager" }, data: profile });
    if (count !== 1) return fail(404, NOT_FOUND);
    await revokeSessions(id);
    await audit("account.update", id, { role: "manager", fullName: profile.fullName });
    return { ok: true };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// { id, password }: ตั้งรหัสผ่านใหม่ทับของเดิม
export async function setManagerPassword(input: unknown): Promise<ManagerResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const id = checkId(fields.id);
  if (typeof id !== "string") return id;
  const password = checkPassword(fields.password);
  if (typeof password !== "string") return password;

  const { count } = await prisma.account.updateMany({
    where: { id, role: "manager" },
    data: { password: await hashPassword(password) },
  });
  if (count !== 1) return fail(404, NOT_FOUND);
  await revokeSessions(id);
  await audit("account.set_password", id, { role: "manager" });
  return { ok: true };
}

// ลบบัญชีทันที: getCurrentUser โหลดบัญชีจาก DB ทุก request ผู้บริหารที่ login ค้างอยู่จึงหลุดทันที (session ถูกลบตาม cascade)
export async function deleteManager(id: unknown): Promise<ManagerResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const deleted = await prisma.account
    .delete({ where: { id: checked, role: "manager" }, select: { fullName: true } })
    .catch(nullIfNotFound);
  if (!deleted) return fail(404, NOT_FOUND);
  await audit("account.delete", checked, { role: "manager", fullName: deleted.fullName });
  return { ok: true };
}

// เลขบัตรของคนเดียว ให้ฟอร์มแก้ไขแสดงค่าเดิม: ไม่ส่งเลขบัตรของทุกคนไปกับตาราง
// scope: เงื่อนไขว่าเป็นบัญชีของหน้านั้นจริง (ฝ่ายวัดผลส่ง IS_ACADEMIC เพราะครูที่เป็นฝ่ายวัดผลมี role หลักเป็น teacher)
// notFound: ข้อความของหน้านั้น (NOT_FOUND ของแต่ละไฟล์)
export async function getCitizenId(
  id: unknown,
  scope: Prisma.AccountWhereInput,
  notFound: string,
): Promise<{ ok: true; citizenId: string } | Failure> {
  const WHAT = "ดึงข้อมูลเลขบัตรประชาชน";
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const account = await prisma.account.findFirst({
    where: { id: checked, ...scope },
    select: { citizenIdEncrypted: true, role: true, fullName: true },
  });
  if (!account) return fail(404, notFound);
  // ดูเลขบัตรของคนอื่นเป็นข้อมูลส่วนบุคคล: บันทึกทุกครั้งที่เปิด (ไม่เก็บเลขบัตร)
  await audit("account.view_citizen_id", checked, { role: account.role, fullName: account.fullName });
  return { ok: true, citizenId: account.citizenIdEncrypted ? decryptCitizenId(account.citizenIdEncrypted) : "" };
}
