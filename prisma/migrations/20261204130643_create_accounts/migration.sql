-- CreateEnum
CREATE TYPE "app_role" AS ENUM ('student', 'teacher', 'academic', 'admin', 'manager');

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "role" "app_role" NOT NULL,
    "full_name" TEXT NOT NULL,
    "student_code" TEXT,
    "classroom" TEXT,
    "name_prefix" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "roll_number" INTEGER,
    "citizen_id_encrypted" TEXT,
    "citizen_id_hash" TEXT,
    "username" TEXT,
    "password" TEXT,
    "learning_subject_group" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_student_code_key" ON "accounts"("student_code");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_citizen_id_hash_key" ON "accounts"("citizen_id_hash");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_username_key" ON "accounts"("username");
