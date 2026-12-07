-- ให้ enum process ตรงกับ Status ใน src/lib/domain.ts (ตารางยังว่างตอนแก้)
-- AlterEnum: waiting -> pending (ตำแหน่งแรกเหมือนเดิม) และเพิ่ม submitted ต่อจาก assigned
ALTER TYPE "process" RENAME VALUE 'waiting' TO 'pending';
ALTER TYPE "process" ADD VALUE 'submitted' AFTER 'assigned';

-- AlterTable
ALTER TABLE "grade_records" ALTER COLUMN "process" SET DEFAULT 'pending';
