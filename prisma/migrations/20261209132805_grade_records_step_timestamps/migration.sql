-- AlterTable
ALTER TABLE "grade_records" ADD COLUMN     "assigned_at" TIMESTAMPTZ,
ADD COLUMN     "requested_at" TIMESTAMPTZ,
ADD COLUMN     "submitted_at" TIMESTAMPTZ,
ADD COLUMN     "teacher_approved_at" TIMESTAMPTZ;
