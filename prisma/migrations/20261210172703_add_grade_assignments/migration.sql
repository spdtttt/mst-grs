-- CreateTable
CREATE TABLE "grade_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "grade_record_id" UUID NOT NULL,
    "teacher_id" UUID,
    "details" TEXT NOT NULL,
    "due_at" TIMESTAMPTZ NOT NULL,
    "attachment_key" TEXT,
    "attachment_name" TEXT,
    "attachment_size" INTEGER,
    "attachment_type" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "grade_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "grade_assignments_grade_record_id_key" ON "grade_assignments"("grade_record_id");

-- CreateIndex
CREATE INDEX "grade_assignments_teacher_id_idx" ON "grade_assignments"("teacher_id");

-- AddForeignKey
ALTER TABLE "grade_assignments" ADD CONSTRAINT "grade_assignments_grade_record_id_fkey" FOREIGN KEY ("grade_record_id") REFERENCES "grade_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grade_assignments" ADD CONSTRAINT "grade_assignments_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- รายละเอียดงานห้ามว่าง
ALTER TABLE "grade_assignments" ADD CONSTRAINT "grade_assignments_details_check" CHECK (btrim("details") <> '');

-- ไฟล์แนบ: key กับชื่อไฟล์มีหรือไม่มีพร้อมกัน, ไม่มีไฟล์ก็ต้องไม่มีขนาด/ชนิด, ขนาดติดลบไม่ได้
-- Prisma สร้าง CHECK ให้ไม่ได้ จึงเขียนเอง
ALTER TABLE "grade_assignments" ADD CONSTRAINT "grade_assignments_attachment_check" CHECK (
    ("attachment_key" IS NULL) = ("attachment_name" IS NULL)
    AND ("attachment_key" IS NOT NULL OR ("attachment_size" IS NULL AND "attachment_type" IS NULL))
    AND ("attachment_size" IS NULL OR "attachment_size" >= 0)
);

-- ปิดการเข้าถึงผ่าน Supabase API เหมือนตารางอื่น: Prisma ต่อด้วย role postgres ซึ่งข้าม RLS
ALTER TABLE "grade_assignments" ENABLE ROW LEVEL SECURITY;
