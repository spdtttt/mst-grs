// ตัวกรองและเลขหน้าของตารางฝั่ง server อ่านจาก query string เช่น ?q=สมชาย&page=2
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const PAGE_SIZE = 50;

// ?q=a&q=b ได้เป็น array: ใช้ค่าแรก
export function param(sp: Awaited<SearchParams>, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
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
