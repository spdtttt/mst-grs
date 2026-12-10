-- ตารางยังว่างตอนเปลี่ยน: ลบ teacher_id ได้โดยไม่เสียข้อมูล
-- DropForeignKey
ALTER TABLE "grade_assignments" DROP CONSTRAINT "grade_assignments_teacher_id_fkey";

-- DropIndex
DROP INDEX "grade_assignments_teacher_id_idx";

-- AlterTable
ALTER TABLE "grade_assignments" DROP COLUMN "teacher_id",
ADD COLUMN     "teacher_ids" UUID[];

-- CreateIndex
CREATE INDEX "grade_assignments_teacher_ids_idx" ON "grade_assignments" USING GIN ("teacher_ids");


-- ต้องมีครูอย่างน้อย 1 คน: Prisma สร้าง CHECK ให้ไม่ได้ จึงเขียนเอง (Prisma สร้าง array แบบ null ได้ จึงตรวจ NOT NULL ในนี้ด้วย)
ALTER TABLE "grade_assignments" ADD CONSTRAINT "grade_assignments_teacher_ids_check" CHECK (
    "teacher_ids" IS NOT NULL AND cardinality("teacher_ids") > 0
);
