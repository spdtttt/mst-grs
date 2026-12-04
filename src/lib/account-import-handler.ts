import * as XLSX from "xlsx";
import { getCurrentUser } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { encryptCitizenId, hashCitizenId } from "@/src/lib/citizen-id";
import { IMPORT_HEADERS, parseAccountRows, type ImportRole, type RowError } from "@/src/lib/account-import";
import { Prisma } from "@/src/generated/prisma/client";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

// CSV จาก Excel ภาษาไทยอาจเป็น UTF-8 หรือ Windows-874 (TIS-620)
function decodeCsv(buf: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-874").decode(buf);
  }
}

function readSheet(buf: Buffer, ext: string): Record<string, unknown>[] {
  // raw: true ให้ CSV คงค่าเป็นข้อความ ไม่แปลง "027898" เป็นตัวเลข
  const wb = ext === "csv" ? XLSX.read(decodeCsv(buf), { type: "string", raw: true }) : XLSX.read(buf, { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { raw: true, defval: "" });
  // หัวตารางอาจมีช่องว่างเกินมา
  return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v])));
}

// คืน null ถ้าไฟล์เสียหรือไม่ใช่ spreadsheet
function readRows(buf: Buffer, ext: string): Record<string, unknown>[] | null {
  try {
    return readSheet(buf, ext);
  } catch {
    return null;
  }
}

function errorResponse(status: number, message: string, errors?: RowError[]): Response {
  return Response.json({ message, ...(errors && { errors }) }, { status });
}

// รับ multipart/form-data ช่อง file (.csv .xlsx .xls)
// ตอบ { created, overwritten } หรือ { message, errors: [{ row, message }] } ถ้ามีแถวผิด (ไม่บันทึกอะไรเลย)
export async function importAccounts(request: Request, role: ImportRole): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return errorResponse(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "admin") return errorResponse(403, "ไม่มีสิทธิ์นำเข้าข้อมูลผู้ใช้");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return errorResponse(400, "ไม่พบไฟล์");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["csv", "xlsx", "xls"].includes(ext)) return errorResponse(400, "รองรับเฉพาะไฟล์ .csv .xlsx .xls");
  if (file.size > MAX_FILE_BYTES) return errorResponse(400, "ไฟล์ใหญ่เกิน 5 MB");

  const rows = readRows(Buffer.from(await file.arrayBuffer()), ext);
  if (!rows) return errorResponse(400, "อ่านไฟล์ไม่ได้");
  if (rows.length === 0) return errorResponse(400, "ไฟล์ไม่มีข้อมูล");
  const missing = IMPORT_HEADERS[role].filter((h) => !(h in rows[0]));
  if (missing.length > 0) return errorResponse(400, `ไม่พบคอลัมน์: ${missing.join(", ")}`);

  const { accounts, errors } = parseAccountRows(role, rows);
  if (errors.length > 0) return errorResponse(400, "ข้อมูลในไฟล์ไม่ถูกต้อง", errors);

  const withHash = accounts.map((a) => ({ ...a, citizenIdHash: hashCitizenId(a.citizenId) }));
  const codes = withHash.flatMap((a) => (a.studentCode ? [a.studentCode] : []));
  const existing = await prisma.account.findMany({
    where: {
      OR: [
        { citizenIdHash: { in: withHash.map((a) => a.citizenIdHash) } },
        ...(codes.length > 0 ? [{ studentCode: { in: codes } }] : []),
      ],
    },
    select: { id: true, role: true, citizenIdHash: true, studentCode: true },
  });
  const byHash = new Map(existing.map((e) => [e.citizenIdHash, e]));
  const byCode = new Map(existing.map((e) => [e.studentCode, e]));

  const creates: Prisma.AccountCreateManyInput[] = [];
  const updates: { id: string; data: Prisma.AccountUpdateInput }[] = [];
  for (const a of withHash) {
    const matchHash = byHash.get(a.citizenIdHash);
    const matchCode = a.studentCode ? byCode.get(a.studentCode) : undefined;
    if (matchHash && matchCode && matchHash.id !== matchCode.id) {
      errors.push({ row: a.row, message: "เลขประจำตัวประชาชนและรหัสนักเรียนตรงกับคนละบัญชีในระบบ" });
      continue;
    }
    const target = matchHash ?? matchCode;
    // กันการเขียนทับบัญชีของ role อื่น เช่น เลขบัตรของครูโผล่ในไฟล์นักเรียน
    if (target && target.role !== role) {
      errors.push({ row: a.row, message: `ข้อมูลนี้เป็นบัญชี ${target.role} อยู่แล้วในระบบ` });
      continue;
    }
    const data: Prisma.AccountCreateManyInput = {
      role,
      fullName: a.fullName,
      namePrefix: a.namePrefix,
      firstName: a.firstName,
      lastName: a.lastName,
      studentCode: a.studentCode,
      classroom: a.classroom,
      rollNumber: a.rollNumber,
      learningSubjectGroup: a.learningSubjectGroup,
      citizenIdEncrypted: encryptCitizenId(a.citizenId),
      citizenIdHash: a.citizenIdHash,
    };
    if (target) updates.push({ id: target.id, data });
    else creates.push(data);
  }
  if (errors.length > 0) return errorResponse(400, "ข้อมูลในไฟล์ขัดกับข้อมูลในระบบ", errors);

  try {
    // shortcut: update ทีละแถวใน transaction เดียว ช้าถ้า overwrite หลายพันแถว, เปลี่ยนเป็น UPDATE ... FROM (VALUES ...) ถ้าเจอ timeout
    await prisma.$transaction([
      prisma.account.createMany({ data: creates }),
      ...updates.map((u) => prisma.account.update({ where: { id: u.id }, data: u.data })),
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return errorResponse(409, "ข้อมูลซ้ำกับบัญชีอื่นในระบบ ไม่ได้บันทึก");
    throw e;
  }

  return Response.json({ created: creates.length, overwritten: updates.length });
}
