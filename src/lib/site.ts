// ข้อมูลของเว็บสำหรับ SEO (metadata, robots.txt, sitemap.xml, structured data): แก้ที่เดียวใช้ทุกที่
// VERCEL_PROJECT_PRODUCTION_URL: Vercel ตั้งให้เองเป็นโดเมน production (ไม่มี https://) ทั้งตอน build และตอนรัน
// ย้ายไปโดเมนของโรงเรียนแล้ว Vercel เปลี่ยนค่านี้ให้เอง, รันในเครื่องใช้โดเมน production เดิม
export const SITE_URL = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "mst-grs.vercel.app"}`;
export const SITE_NAME = "MST GRS";
export const SCHOOL_NAME = "โรงเรียนเมืองสุราษฎร์ธานี";
export const SITE_TITLE = `${SITE_NAME} | ระบบแก้ไขผลการเรียนคงค้าง ${SCHOOL_NAME}`;
// ข้อความใต้ลิงก์ในผลการค้นหา: ใส่คำที่คนค้นจริง (แก้ 0 ร มผ มส, ชื่อโรงเรียน) ยาวไม่เกิน ~160 ตัวอักษร
export const SITE_DESCRIPTION =
  `ระบบแก้ไขผลการเรียนคงค้าง (0, ร, มผ, มส) ออนไลน์ของ${SCHOOL_NAME} นักเรียนยื่นคำร้อง คุณครูมอบหมายงานและส่งผล ฝ่ายวัดผลอนุมัติ ติดตามสถานะได้ทุกขั้นตอน`;
// รูปตอนแชร์ลิงก์ (LINE, Facebook): รูปโรงเรียนเดียวกับพื้นหลังหน้าเข้าสู่ระบบ
export const SHARE_IMAGE = { url: "/60477784_1373159512836109_3187445730310619136_n.jpg", width: 2048, height: 1152, alt: SCHOOL_NAME };
