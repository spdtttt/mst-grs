-- DropIndex: unique ด้านล่างขึ้นต้นด้วย student_code ใช้ค้นแทนกันได้
DROP INDEX "grade_records_student_code_idx";

-- CreateIndex
CREATE UNIQUE INDEX "grade_records_student_code_subject_code_year_semester_key" ON "grade_records"("student_code", "subject_code", "year", "semester");
