-- CreateTable
CREATE TABLE "login_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "login_attempts_key_created_at_idx" ON "login_attempts"("key", "created_at");

-- ปิดการเข้าถึงผ่าน Supabase API เหมือนตารางอื่น: Prisma ต่อด้วย role postgres ซึ่งข้าม RLS
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;
