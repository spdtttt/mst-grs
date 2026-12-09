// ตั้งค่า Google Drive สำหรับงานเก็บถาวรอัตโนมัติ (src/lib/grade-archive.ts): รันครั้งเดียว หรือรันใหม่เมื่อสิทธิ์หมดอายุ/ถูกถอน
//
// ก่อนรัน (ทำครั้งเดียวใน https://console.cloud.google.com ด้วยบัญชี Google ที่จะเก็บไฟล์):
//   1. สร้าง project แล้วเปิด "Google Drive API" (APIs & Services > Library)
//   2. Google Auth Platform (OAuth consent screen): User type = External, เพิ่ม scope .../auth/drive.file
//      แล้วกด Publish app ให้เป็น "In production" (ถ้าค้างที่ Testing refresh token จะหมดอายุใน 7 วัน)
//   3. Clients > Create client > Application type = Desktop app
//   4. ใส่ GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET ลง .env
// แล้วรัน: node scripts/google-drive-setup.mjs  -> เปิดลิงก์ที่ขึ้น -> ล็อกอินและกดอนุญาต
// สคริปต์จะสร้างโฟลเดอร์บน Drive (scope drive.file เขียนได้เฉพาะโฟลเดอร์ที่แอปสร้าง) และเขียน
// GOOGLE_REFRESH_TOKEN, GOOGLE_DRIVE_FOLDER_ID ลง .env ให้เอง (ไม่พิมพ์ค่าออกหน้าจอ)
// จากนั้นใส่ env ทั้ง 4 ตัวใน Vercel (Project Settings > Environment Variables > Production) แล้ว deploy ใหม่
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ENV_FILE = ".env";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_NAME = "MST GRS - ผลการเรียนที่แก้ไขแล้ว";

if (!existsSync(ENV_FILE)) throw new Error("ไม่พบไฟล์ .env: รันสคริปต์นี้จากโฟลเดอร์ของโปรเจกต์");
process.loadEnvFile(ENV_FILE);
const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
if (!clientId || !clientSecret) throw new Error("ใส่ GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET ใน .env ก่อน");

// แทนที่บรรทัด KEY=... เดิมใน .env หรือเพิ่มต่อท้าย: บรรทัดอื่นไม่ถูกแตะ
function saveEnv(values) {
  let text = readFileSync(ENV_FILE, "utf8");
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}="${value}"`;
    const pattern = new RegExp(`^${key}=.*$`, "m");
    text = pattern.test(text) ? text.replace(pattern, () => line) : `${text.replace(/\n?$/, "\n")}${line}\n`;
  }
  writeFileSync(ENV_FILE, text);
}

async function googleJson(res, what) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${what} ไม่สำเร็จ (HTTP ${res.status}): ${data.error_description ?? data.error?.message ?? data.error ?? ""}`);
  return data;
}

// รอ Google ส่ง code กลับมาที่ http://127.0.0.1:<port> (Desktop app client รับ loopback ทุก port)
// state กัน request ปลอมจากเว็บอื่น, PKCE กัน code ถูกดักไปใช้
const state = randomBytes(16).toString("base64url");
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");

const { code, redirectUri } = await new Promise((resolve, reject) => {
  const redirect = { uri: "" };
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/") return void res.writeHead(404).end();
    const ok = url.searchParams.get("state") === state && url.searchParams.get("code");
    res.writeHead(ok ? 200 : 400, { "content-type": "text/plain; charset=utf-8" });
    res.end(ok ? "ตั้งค่าเสร็จแล้ว ปิดหน้านี้แล้วกลับไปที่ terminal ได้เลย" : "ไม่สำเร็จ ลองรันสคริปต์ใหม่");
    server.close();
    if (ok) resolve({ code: url.searchParams.get("code"), redirectUri: redirect.uri });
    else reject(new Error(`Google ไม่ได้ส่ง code กลับมา: ${url.searchParams.get("error") ?? "state ไม่ตรง"}`));
  });
  server.listen(0, "127.0.0.1", () => {
    // เก็บไว้ตอนนี้: หลัง server.close() อ่าน address() ไม่ได้แล้ว และ redirect_uri ตอนแลก token ต้องตรงกับตอนขอสิทธิ์
    redirect.uri = `http://127.0.0.1:${server.address().port}`;
    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirect.uri,
      response_type: "code",
      scope: SCOPE,
      access_type: "offline",
      prompt: "consent",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();
    console.log(`เปิดลิงก์นี้ในเบราว์เซอร์ แล้วล็อกอินด้วยบัญชีที่จะเก็บไฟล์:\n\n${auth}\n`);
  });
});

const tokens = await googleJson(
  await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    }),
  }),
  "แลก code เป็น token",
);
if (!tokens.refresh_token) throw new Error("Google ไม่ส่ง refresh token กลับมา: ลองถอนสิทธิ์แอปใน myaccount.google.com/permissions แล้วรันใหม่");
const auth = { authorization: `Bearer ${tokens.access_token}` };

// รันซ้ำ (ขอสิทธิ์ใหม่): ใช้โฟลเดอร์เดิมถ้ายังเข้าถึงได้และไม่อยู่ในถังขยะ ไม่สร้างโฟลเดอร์ใหม่ทุกครั้ง
let folder = null;
const existing = process.env.GOOGLE_DRIVE_FOLDER_ID;
if (existing) {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing)}?fields=id,webViewLink,trashed`, { headers: auth });
  const data = res.ok ? await res.json() : null;
  if (data && !data.trashed) folder = data;
}
if (!folder) {
  folder = await googleJson(
    await fetch("https://www.googleapis.com/drive/v3/files?fields=id,webViewLink", {
      method: "POST",
      headers: { ...auth, "content-type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
    }),
    "สร้างโฟลเดอร์บน Google Drive",
  );
}

saveEnv({ GOOGLE_REFRESH_TOKEN: tokens.refresh_token, GOOGLE_DRIVE_FOLDER_ID: folder.id });
console.log(`บันทึก GOOGLE_REFRESH_TOKEN และ GOOGLE_DRIVE_FOLDER_ID ลง .env แล้ว\nโฟลเดอร์: ${folder.webViewLink}`);
