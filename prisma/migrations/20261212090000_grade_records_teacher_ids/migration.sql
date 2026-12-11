-- grade_records.teacher_ids: id ในบัญชีของครูแต่ละคนใน teachers (ลำดับเดียวกัน) ให้หน้าครูค้นด้วย id แทนชื่อ
-- AlterTable
ALTER TABLE "grade_records" ADD COLUMN     "teacher_ids" UUID[];

-- เติมแถวที่มีอยู่: จับคู่ชื่อแบบเดียวกับตอนนำเข้า (ชื่อ นามสกุล ไม่สนคำนำหน้า, คำนำหน้าชุดเดียวกับ TEACHER_PREFIXES)
-- ชื่อที่ตรงกับครูหลายคน: subquery ได้หลายแถวแล้ว error, ไม่พบ: ได้ NULL แล้ว CHECK ด้านล่างไม่ผ่าน -> migration ยกเลิกทั้งหมด
UPDATE "grade_records" g SET "teacher_ids" = ARRAY(
  SELECT (
    SELECT a."id" FROM "accounts" a
    WHERE (a."role" = 'teacher' OR EXISTS (SELECT 1 FROM "profile_roles" p WHERE p."profile_id" = a."id" AND p."role" = 'teacher'))
      AND a."first_name" || ' ' || a."last_name"
        = regexp_replace(t.name, '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|ว่าที่ ร\.ต\.หญิง|ว่าที่ ร\.ต\.|นางสาว|นาง|นาย|ดร\.)\s*', '')
  )
  FROM unnest(g."teachers") WITH ORDINALITY AS t(name, i)
  ORDER BY t.i
);

-- ครบทุกคนใน teachers และไม่มีช่องว่าง (array_position หา NULL ได้)
ALTER TABLE "grade_records" ADD CONSTRAINT "grade_records_teacher_ids_check" CHECK (
  "teacher_ids" IS NOT NULL
  AND cardinality("teacher_ids") > 0
  AND cardinality("teacher_ids") = cardinality("teachers")
  AND array_position("teacher_ids", NULL) IS NULL
);

-- CreateIndex
CREATE INDEX "grade_records_teacher_ids_idx" ON "grade_records" USING GIN ("teacher_ids");
