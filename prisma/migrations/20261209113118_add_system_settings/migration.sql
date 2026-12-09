-- CreateTable
CREATE TABLE "system_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "open_date" DATE NOT NULL,
    "close_date" DATE NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- แถวเดียวเท่านั้น และวันสุดท้ายต้องไม่ก่อนวันเปิด: Prisma สร้าง CHECK ให้ไม่ได้ จึงเขียนเอง
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_single_row" CHECK ("id" = 1);
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_close_after_open" CHECK ("close_date" >= "open_date");

-- ปิดการเข้าถึงผ่าน Supabase API เหมือนตารางอื่น: Prisma ต่อด้วย role postgres ซึ่งข้าม RLS
ALTER TABLE "system_settings" ENABLE ROW LEVEL SECURITY;
