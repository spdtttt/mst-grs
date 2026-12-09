-- CreateTable
CREATE TABLE "grade_archives" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "success" BOOLEAN NOT NULL,
    "close_date" DATE,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "file_name" TEXT,
    "drive_file_url" TEXT,
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grade_archives_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grade_archives_created_at_idx" ON "grade_archives"("created_at");

-- หนึ่งช่วงเปิดระบบเก็บถาวรสำเร็จได้ครั้งเดียว (แถว error ซ้ำได้): Prisma สร้าง partial index ให้ไม่ได้ จึงเขียนเอง
CREATE UNIQUE INDEX "grade_archives_success_close_date_key" ON "grade_archives"("close_date") WHERE "success";

-- ปิดการเข้าถึงผ่าน Supabase API เหมือนตารางอื่น: Prisma ต่อด้วย role postgres ซึ่งข้าม RLS
ALTER TABLE "grade_archives" ENABLE ROW LEVEL SECURITY;
