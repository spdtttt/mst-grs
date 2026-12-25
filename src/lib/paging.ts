// ตัวกรองและเลขหน้าของตารางฝั่ง server อ่านจาก query string เช่น ?q=สมชาย&page=2
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const PAGE_SIZE = 50;

// ?q=a&q=b ได้เป็น array: ใช้ค่าแรก, ตัด NUL (%00) ทิ้ง: text ของ Postgres ไม่รับ query จะ error
export function param(sp: Awaited<SearchParams>, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v)?.replaceAll("\0", "").trim() ?? "";
}

// ตัวกรองและเลขหน้าที่ใช้อยู่ เป็น "?grade=3&page=2" (ไม่มี = ""): พกไปหน้ารายละเอียดแล้วกลับมาที่เดิม
// เฉพาะ key ที่รู้จัก และไม่รับ URL ปลายทางจาก query (open redirect)
export function filterQuery(sp: Awaited<SearchParams>): string {
  const entries = ["status", "grade", "room", "q", "page"].map((key) => [key, param(sp, key)]).filter(([, value]) => value);
  return entries.length > 0 ? `?${new URLSearchParams(entries)}` : "";
}

// เลขหน้าที่ขอ บีบให้อยู่ใน 1..จำนวนหน้า (ลบแถวสุดท้ายของหน้าสุดท้ายแล้วไม่ค้างที่หน้าว่าง)
// size: จำนวนแถวต่อหน้า (ค่าเริ่มต้น PAGE_SIZE)
export function pageOf(sp: Awaited<SearchParams>, total: number, size = PAGE_SIZE): { page: number; pages: number; offset: number } {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(param(sp, "page"))) || 1));
  return { page, pages, offset: (page - 1) * size };
}

// คำค้นสำหรับ ILIKE: escape % _ \ ให้ค้นเป็นตัวอักษรตรงๆ
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, "\\$&")}%`;
}
