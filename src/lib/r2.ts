import { AwsClient } from "aws4fetch";

// ขนาด/ชนิด/จำนวนไฟล์ที่รับอยู่ใน src/lib/attachments.ts

// Cloudflare R2 (S3 API) bucket ส่วนตัวสำหรับไฟล์แนบของงาน: ไม่มี URL สาธารณะ อัปโหลด/ดาวน์โหลดผ่าน signed URL อายุสั้นเท่านั้น
// env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (ดู .env.example)
// CORS ของ bucket อนุญาตแค่ PUT/GET จาก mst-grs.vercel.app และ localhost:3000 (ตั้งผ่าน Cloudflare API ไม่ได้อยู่ในโค้ด)

const URL_TTL = 600; // วินาที: พออัปโหลดไฟล์ 10 MB บนเน็ตช้า และลิงก์ที่หลุดไปก็ใช้ได้ไม่นาน

// สร้าง client ครั้งเดียวต่อ instance (เก็บ cache ของ signing key ไว้ใช้ซ้ำ)
const cached: { client?: AwsClient } = {};
function r2(): { client: AwsClient; base: string } {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) throw new Error("ยังไม่ได้ตั้งค่า R2 (env R2_*)");
  cached.client ??= new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
  return { client: cached.client, base: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}` };
}

function objectUrl(key: string): URL {
  return new URL(`${r2().base}/${key.split("/").map(encodeURIComponent).join("/")}`);
}

// ลิงก์ PUT สำหรับเบราว์เซอร์: เซ็น content-type และ content-length ด้วย (allHeaders)
// R2 รับเฉพาะไฟล์ขนาดและชนิดตามที่ server อนุญาต ส่งไฟล์อื่นมาแทนลายเซ็นไม่ตรง
export async function presignUpload(key: string, size: number, type: string): Promise<string> {
  const url = objectUrl(key);
  url.searchParams.set("X-Amz-Expires", String(URL_TTL));
  const signed = await r2().client.sign(url, {
    method: "PUT",
    headers: { "content-type": type, "content-length": String(size) },
    aws: { signQuery: true, allHeaders: true },
  });
  return signed.url;
}

// ลิงก์ GET อายุ 1 นาที (ใช้ redirect ทันทีหลังเช็คสิทธิ์) ตั้งชื่อไฟล์ตอนดาวน์โหลดเป็นชื่อเดิม (key เป็น uuid)
export async function presignDownload(key: string, name: string): Promise<string> {
  const url = objectUrl(key);
  url.searchParams.set("X-Amz-Expires", "60");
  // encodeURIComponent ไม่ encode ' ( ) * แต่ RFC 5987 (filename*) ไม่ให้มี
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  url.searchParams.set("response-content-disposition", `attachment; filename*=UTF-8''${encoded}`);
  const signed = await r2().client.sign(url, { method: "GET", aws: { signQuery: true } });
  return signed.url;
}

// ขนาดของ object ที่อัปโหลดแล้ว (null = ไม่มี object นี้): เช็คก่อนบันทึกว่าเบราว์เซอร์อัปโหลดสำเร็จจริง
export async function objectSize(key: string): Promise<number | null> {
  const res = await r2().client.fetch(objectUrl(key), { method: "HEAD" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`R2 HEAD ${res.status}`);
  return Number(res.headers.get("content-length"));
}

// ลบ object ทีละตัวพร้อมกัน (R2 ตอบ 204 แม้ไม่มี object นั้น): เรียกหลังลบแถวใน DB สำเร็จแล้ว
// ลบไม่สำเร็จแค่ log ไว้: ไฟล์ค้างใน bucket ไม่ทำให้ข้อมูลผิด
export async function deleteObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const results = await Promise.allSettled(
    keys.map(async (key) => {
      const res = await r2().client.fetch(objectUrl(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`R2 DELETE ${res.status} ${key}`);
    }),
  );
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length > 0) console.error("[r2] ลบไฟล์ไม่สำเร็จ", failed.map((r) => (r as PromiseRejectedResult).reason));
}
