-- CreateTable
CREATE TABLE "grade_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "subject_code" TEXT NOT NULL,
    "subject_name" TEXT NOT NULL,
    "credit" TEXT NOT NULL,
    "classroom" TEXT NOT NULL,
    "teachers" TEXT[],
    "student_code" TEXT NOT NULL,
    "student_name" TEXT NOT NULL,
    "roll_number" INTEGER NOT NULL,
    "year" TEXT NOT NULL,
    "semester" TEXT NOT NULL,
    "original_grade" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grade_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grade_records_student_code_idx" ON "grade_records"("student_code");

-- ปิดการเข้าถึงผ่าน Supabase API เหมือนตารางอื่น: Prisma ต่อด้วย role postgres ซึ่งข้าม RLS
ALTER TABLE "grade_records" ENABLE ROW LEVEL SECURITY;
