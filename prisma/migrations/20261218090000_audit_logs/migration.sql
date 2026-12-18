-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "actor_role" "app_role",
    "actor_name" TEXT,
    "action" TEXT NOT NULL,
    "target_id" TEXT,
    "detail" JSONB,
    "ip" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_target_id_idx" ON "audit_logs"("target_id");

-- เปิด RLS โดยไม่มี policy: API สาธารณะของ Supabase (anon/authenticated) อ่าน/เขียนไม่ได้ แอปต่อด้วย role postgres ซึ่งข้าม RLS
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;

-- เขียนได้อย่างเดียว: บั๊กหรือโค้ดในอนาคตแก้/ลบประวัติไม่ได้ (ต้องลบ trigger ใน migration ก่อน เช่นถ้าจะล้างแถวเก่า)
CREATE FUNCTION "audit_logs_append_only"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs เป็นแบบเขียนอย่างเดียว แก้ไขหรือลบไม่ได้';
END;
$$;

CREATE TRIGGER "audit_logs_append_only"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "audit_logs_append_only"();
