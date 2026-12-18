import * as XLSX from "xlsx";
import { getCurrentUser } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { encryptCitizenId, hashCitizenId } from "@/src/lib/crypto/citizen-id";
import {
  IMPORT_HEADERS,
  parseAccountRows,
  type ImportRole,
  type RowError,
  type SheetRow,
} from "@/src/lib/accounts/parse-rows";
import { Prisma } from "@/src/generated/prisma/client";
import { audit } from "@/src/lib/audit";

const MAX_FILE_BYTES = 4 * 1024 * 1024;

// CSV จาก Excel ภาษาไทยอาจเป็น UTF-8 หรือ Windows-874 (TIS-620)
function decodeCsv(buf: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-874").decode(buf);
  }
}

type Sheet = { name: string; rows: Record<string, unknown>[] };

// อ่านทุก sheet (ไฟล์นักเรียนแยก sheet ตามระดับชั้น)
function readSheets(buf: Buffer, ext: string): Sheet[] {
  // raw: true ให้ CSV คงค่าเป็นข้อความ ไม่แปลง "027898" เป็นตัวเลข
  const wb = ext === "csv" ? XLSX.read(decodeCsv(buf), { type: "string", raw: true }) : XLSX.read(buf, { type: "buffer" });
  return wb.SheetNames.map((name) => {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { raw: true, defval: "" });
    // หัวตารางอาจมีช่องว่างเกินมา
    return { name, rows: rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v]))) };
  });
}

// คืน null ถ้าไฟล์เสียหรือไม่ใช่ spreadsheet
function readFile(buf: Buffer, ext: string): Sheet[] | null {
  try {
    return readSheets(buf, ext);
  } catch {
    return null;
  }
}

export function errorResponse(status: number, message: string, errors?: RowError[]): Response {
  return Response.json({ message, ...(errors && { errors }) }, { status });
}

// อ่านไฟล์จาก multipart/form-data ช่อง file (.csv .xlsx .xls) แล้วรวมทุก sheet เป็นแถวเดียวกัน
// คืน Response ถ้าไฟล์ใช้ไม่ได้ (ผิดชนิด ใหญ่เกิน อ่านไม่ได้ ไม่มีข้อมูล หรือคอลัมน์ไม่ครบ): ใช้ร่วมกับการนำเข้าผลการเรียน
export async function readImportRows(request: Request, headers: string[]): Promise<Response | SheetRow[]> {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return errorResponse(400, "ไม่พบไฟล์");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["csv", "xlsx", "xls"].includes(ext)) return errorResponse(400, "รองรับเฉพาะไฟล์ .csv .xlsx .xls");
  if (file.size > MAX_FILE_BYTES) return errorResponse(400, "ไฟล์ใหญ่เกิน 4 MB");

  const sheets = readFile(Buffer.from(await file.arrayBuffer()), ext)?.filter((s) => s.rows.length > 0);
  if (!sheets) return errorResponse(400, "อ่านไฟล์ไม่ได้");
  if (sheets.length === 0) return errorResponse(400, "ไฟล์ไม่มีข้อมูล");
  for (const s of sheets) {
    const missing = headers.filter((h) => !(h in s.rows[0]));
    if (missing.length > 0) return errorResponse(400, `sheet "${s.name}" ไม่พบคอลัมน์: ${missing.join(", ")}`);
  }
  return sheets.flatMap((s) => s.rows.map((cells, i) => ({ sheet: s.name, row: i + 2, cells })));
}

// รับ multipart/form-data ช่อง file (.csv .xlsx .xls)
// ตอบ { created, overwritten } หรือ { message, errors: [{ sheet, row, message }] } ถ้ามีแถวผิด (ไม่บันทึกอะไรเลย)
export async function importAccounts(request: Request, role: ImportRole): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return errorResponse(401, "กรุณาเข้าสู่ระบบ");
  if (user.role !== "admin") return errorResponse(403, "ไม่มีสิทธิ์นำเข้าข้อมูลผู้ใช้");

  const rows = await readImportRows(request, IMPORT_HEADERS[role]);
  if (rows instanceof Response) return rows;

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
  const updates: { id: string; data: Prisma.AccountCreateManyInput }[] = [];
  for (const a of withHash) {
    const matchHash = byHash.get(a.citizenIdHash);
    const matchCode = a.studentCode ? byCode.get(a.studentCode) : undefined;
    if (matchHash && matchCode && matchHash.id !== matchCode.id) {
      errors.push({ sheet: a.sheet, row: a.row, message: "เลขประจำตัวประชาชนและรหัสนักเรียนตรงกับคนละบัญชีในระบบ" });
      continue;
    }
    const target = matchHash ?? matchCode;
    // กันการเขียนทับบัญชีของ role อื่น เช่น เลขบัตรของครูโผล่ในไฟล์นักเรียน
    if (target && target.role !== role) {
      errors.push({ sheet: a.sheet, row: a.row, message: `ข้อมูลนี้เป็นบัญชี ${target.role} อยู่แล้วในระบบ` });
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
    // เขียนทับทั้งหมดใน UPDATE เดียว: update ทีละแถวหลายพันแถวช้าจน transaction หมดเวลา
    // role ไม่ต้อง update: บัญชีที่ role ไม่ตรงถูกตีกลับไปแล้วข้างบน
    const col = <K extends keyof Prisma.AccountCreateManyInput>(k: K): Prisma.AccountCreateManyInput[K][] =>
      updates.map((u) => u.data[k]);
    await prisma.$transaction(
      [
        prisma.account.createMany({ data: creates }),
        prisma.$executeRaw`
          UPDATE "accounts" AS a SET
            "full_name" = v.full_name, "name_prefix" = v.name_prefix, "first_name" = v.first_name,
            "last_name" = v.last_name, "student_code" = v.student_code, "classroom" = v.classroom,
            "roll_number" = v.roll_number, "learning_subject_group" = v.learning_subject_group,
            "citizen_id_encrypted" = v.citizen_id_encrypted, "citizen_id_hash" = v.citizen_id_hash
          FROM unnest(
            ${updates.map((u) => u.id)}::uuid[], ${col("fullName")}::text[], ${col("namePrefix")}::text[],
            ${col("firstName")}::text[], ${col("lastName")}::text[], ${col("studentCode")}::text[],
            ${col("classroom")}::text[], ${col("rollNumber")}::int[], ${col("learningSubjectGroup")}::text[],
            ${col("citizenIdEncrypted")}::text[], ${col("citizenIdHash")}::text[]
          ) AS v(id, full_name, name_prefix, first_name, last_name, student_code, classroom,
                 roll_number, learning_subject_group, citizen_id_encrypted, citizen_id_hash)
          WHERE a."id" = v.id`,
        // บัญชีที่ถูกเขียนทับหลุดจากระบบทันทีเหมือนแก้ผ่านฟอร์ม (เลขบัตรอาจเปลี่ยน ซึ่งเป็นรหัสผ่านของนักเรียน)
        prisma.session.deleteMany({ where: { accountId: { in: updates.map((u) => u.id) } } }),
      ],
      // ค่าเริ่มต้น 5 วินาทีไม่พอกับไฟล์นักเรียนทั้งโรงเรียน: ให้เท่ากับเวลาสูงสุดของ function บน Vercel (300 วินาที)
      { timeout: 300_000 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return errorResponse(409, "ข้อมูลซ้ำกับบัญชีอื่นในระบบ ไม่ได้บันทึก");
    throw e;
  }

  await audit("account.import", null, { role, created: creates.length, overwritten: updates.length });
  return Response.json({ created: creates.length, overwritten: updates.length });
}
