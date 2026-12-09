// อัปโหลดไฟล์เข้า Google Drive ด้วย OAuth ของบัญชี Google ปกติ (refresh token) เรียก REST ตรงๆ ไม่ใช้ googleapis
// ค่าทั้งหมดได้จาก scripts/google-drive-setup.mjs (ดูขั้นตอนตั้งค่าในไฟล์นั้น)
// scope drive.file: แอปแตะได้เฉพาะไฟล์/โฟลเดอร์ที่แอปสร้างเอง token รั่วก็อ่านไฟล์อื่นใน Drive ไม่ได้

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

type DriveEnv = { clientId: string; clientSecret: string; refreshToken: string; folderId: string };

function driveEnv(): DriveEnv {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  if (!clientId || !clientSecret || !refreshToken || !folderId)
    throw new Error("ยังไม่ได้ตั้งค่า Google Drive (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, GOOGLE_DRIVE_FOLDER_ID)");
  return { clientId, clientSecret, refreshToken, folderId };
}

// ข้อความ error จาก Google ไม่มี token อยู่ในนั้น บันทึกลง DB/log ได้ ตัดให้สั้นกันข้อความยาวผิดปกติ
async function googleError(what: string, res: Response): Promise<Error> {
  const body = (await res.text()).slice(0, 300);
  return new Error(`${what} ไม่สำเร็จ (HTTP ${res.status}): ${body}`);
}

// ใช้ refresh token ทุกครั้งที่งานรัน: Google ยกเลิก refresh token ที่ไม่ถูกใช้ 6 เดือน
export async function getAccessToken(): Promise<string> {
  const env = driveEnv();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env.clientId,
      client_secret: env.clientSecret,
      refresh_token: env.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (res.status === 400 || res.status === 401) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (data.error === "invalid_grant")
      throw new Error("สิทธิ์ Google Drive หมดอายุหรือถูกถอน ต้องรัน scripts/google-drive-setup.mjs ใหม่แล้วอัปเดต GOOGLE_REFRESH_TOKEN");
    throw new Error(`ขอ access token จาก Google ไม่สำเร็จ (HTTP ${res.status}): ${data.error ?? "unknown"}`);
  }
  if (!res.ok) throw await googleError("ขอ access token จาก Google", res);
  return ((await res.json()) as { access_token: string }).access_token;
}

export type DriveFile = { id: string; url: string };

// resumable upload: ไม่ติดเพดาน 5 MB ของ multipart upload
// ตรวจขนาดไฟล์ที่ Drive รับไว้ต้องเท่ากับที่ส่ง: คนเรียกจะลบข้อมูลต้นทางหลังจากนี้ ห้ามเชื่อแค่ HTTP 200
export async function uploadXlsxToDrive(accessToken: string, name: string, bytes: Uint8Array): Promise<DriveFile> {
  const { folderId } = driveEnv();
  const start = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json; charset=UTF-8",
        "x-upload-content-type": XLSX_MIME,
        "x-upload-content-length": String(bytes.length),
      },
      body: JSON.stringify({ name, parents: [folderId], mimeType: XLSX_MIME }),
    },
  );
  if (!start.ok) throw await googleError("เริ่มอัปโหลดไฟล์ขึ้น Google Drive", start);
  const location = start.headers.get("location");
  if (!location) throw new Error("Google Drive ไม่ส่ง URL สำหรับอัปโหลดกลับมา");

  const res = await fetch(location, {
    method: "PUT",
    headers: { "content-type": XLSX_MIME },
    body: new Blob([bytes as BlobPart], { type: XLSX_MIME }),
  });
  if (!res.ok) throw await googleError("อัปโหลดไฟล์ขึ้น Google Drive", res);
  const file = (await res.json()) as { id?: string; size?: string };
  if (!file.id || Number(file.size) !== bytes.length)
    throw new Error(`ไฟล์บน Google Drive ไม่ครบ (ส่ง ${bytes.length} bytes, Drive ได้ ${file.size ?? "?"} bytes)`);
  // ไม่ใช้ webViewLink: ไฟล์ xlsx ได้ลิงก์ docs.google.com ซึ่งหน้า admin ไม่รับ
  return { id: file.id, url: `https://drive.google.com/file/d/${file.id}/view` };
}
