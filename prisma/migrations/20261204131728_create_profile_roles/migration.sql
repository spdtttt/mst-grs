-- CreateTable
CREATE TABLE "profile_roles" (
    "profile_id" UUID NOT NULL,
    "role" "app_role" NOT NULL,

    CONSTRAINT "profile_roles_pkey" PRIMARY KEY ("profile_id","role")
);

-- AddForeignKey
ALTER TABLE "profile_roles" ADD CONSTRAINT "profile_roles_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ปิดการเข้าถึงผ่าน Supabase API (anon/authenticated): Prisma ต่อด้วย role postgres ซึ่งข้าม RLS
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "profile_roles" ENABLE ROW LEVEL SECURITY;
