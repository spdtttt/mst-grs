import { importGradeRecords } from "@/src/lib/grade-records";

// นำเข้ารายการผลการเรียนคงค้างจาก .csv .xlsx .xls (form-data ช่อง file) เฉพาะ admin
export async function POST(request: Request): Promise<Response> {
  return importGradeRecords(request);
}
