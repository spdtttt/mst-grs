-- ไฟล์แนบของงาน: จากช่อง attachment_* (ได้ไฟล์เดียว) เป็นตาราง grade_assignment_files (งานละหลายไฟล์)
-- CreateTable
CREATE TABLE "grade_assignment_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "assignment_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "grade_assignment_files_pkey" PRIMARY KEY ("id"),
    -- ตรงกับที่หน้าครูรับ (MAX_FILE_SIZE ใน src/lib/r2.ts): 10 MB
    CONSTRAINT "grade_assignment_files_size_check" CHECK ("size" BETWEEN 0 AND 10485760),
    CONSTRAINT "grade_assignment_files_name_check" CHECK (btrim("name") <> '')
);

-- CreateIndex
CREATE UNIQUE INDEX "grade_assignment_files_key_key" ON "grade_assignment_files"("key");

-- CreateIndex
CREATE INDEX "grade_assignment_files_assignment_id_idx" ON "grade_assignment_files"("assignment_id");

-- AddForeignKey
ALTER TABLE "grade_assignment_files" ADD CONSTRAINT "grade_assignment_files_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "grade_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- เหมือนทุกตาราง: แอปต่อด้วย role postgres (ข้าม RLS) เปิดไว้กันการเข้าถึงผ่าน Supabase API
ALTER TABLE "grade_assignment_files" ENABLE ROW LEVEL SECURITY;

-- ย้ายไฟล์แนบเดิม (ถ้ามี) มาตารางใหม่ก่อนลบช่องเก่า
INSERT INTO "grade_assignment_files" ("assignment_id", "key", "name", "size", "type", "created_at")
SELECT "id", "attachment_key", "attachment_name", "attachment_size", "attachment_type", "created_at"
FROM "grade_assignments"
WHERE "attachment_key" IS NOT NULL;

-- AlterTable
ALTER TABLE "grade_assignments" DROP CONSTRAINT "grade_assignments_attachment_check";
ALTER TABLE "grade_assignments" DROP COLUMN "attachment_key",
DROP COLUMN "attachment_name",
DROP COLUMN "attachment_size",
DROP COLUMN "attachment_type";
