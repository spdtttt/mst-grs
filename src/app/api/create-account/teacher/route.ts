import { importAccounts } from "@/src/lib/accounts/import";

// นำเข้าครูจาก .csv .xlsx .xls (form-data ช่อง file)
export async function POST(request: Request): Promise<Response> {
  return importAccounts(request, "teacher");
}
