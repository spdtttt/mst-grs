import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

// ตัด - และช่องว่างออก แล้วตรวจว่าเป็นเลข 13 หลักที่หลักสุดท้าย (check digit) ถูกต้อง: คืน null ถ้าไม่ถูก
// checkDigit = false: ไฟล์ครูมีเลขที่ check digit ไม่ผ่าน (อาจเป็นรหัสที่โรงเรียนออกเอง) ตรวจแค่ 13 หลัก
export function normalizeCitizenId(value: string, checkDigit = true): string | null {
  const id = value.replace(/[\s-]/g, "");
  if (!/^\d{13}$/.test(id)) return null;
  if (!checkDigit) return id;
  const sum = [...id.slice(0, 12)].reduce((s, d, i) => s + Number(d) * (13 - i), 0);
  return (11 - (sum % 11)) % 10 === Number(id[12]) ? id : null;
}

function key(name: "CITIZEN_ID_ENC_KEY" | "CITIZEN_ID_HASH_KEY"): Buffer {
  const k = Buffer.from(process.env[name] ?? "", "base64");
  if (k.length !== 32) throw new Error(`${name} ต้องเป็น base64 ขนาด 32 bytes`);
  return k;
}

// AES-256-GCM: เก็บเป็น base64 ของ iv(12) + tag(16) + ciphertext
export function encryptCitizenId(id: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("CITIZEN_ID_ENC_KEY"), iv);
  const data = Buffer.concat([cipher.update(id, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

export function decryptCitizenId(encrypted: string): string {
  const buf = Buffer.from(encrypted, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key("CITIZEN_ID_ENC_KEY"), buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
}

// HMAC ไม่ใช่ SHA-256 เปล่า: เลขบัตรมีแค่ ~10^12 แบบ ถ้าไม่มี key ไล่เดาจาก hash ได้
export function hashCitizenId(id: string): string {
  return createHmac("sha256", key("CITIZEN_ID_HASH_KEY")).update(id).digest("hex");
}
