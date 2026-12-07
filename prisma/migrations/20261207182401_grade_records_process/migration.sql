-- CreateEnum
CREATE TYPE "process" AS ENUM ('waiting', 'requested', 'assigned', 'teacher_approved', 'completed');

-- AlterTable
ALTER TABLE "grade_records" ADD COLUMN     "process" "process" NOT NULL DEFAULT 'waiting';
