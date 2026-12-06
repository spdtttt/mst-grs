"use client";
import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";

type RowError = { sheet: string; row: number; message: string };
type Result = { ok: boolean; message: string; errors?: RowError[] };

const MAX_SHOWN_ERRORS = 50;

// ข้อความที่ต่างกันของแต่ละ role (ตรงกับ ImportRole ใน parse-rows.ts)
const TEXT = {
  student: {
    who: "นักเรียน",
    sheets: "แยก sheet ตามระดับชั้นได้",
    match: "เลขประจำตัวประชาชนหรือรหัสนักเรียนตรงกัน",
  },
  teacher: {
    who: "ครู",
    sheets: "หลาย sheet ได้",
    match: "เลขประจำตัวประชาชนตรงกัน รหัสผ่านที่ตั้งไว้ไม่เปลี่ยน",
  },
};

// นำเข้าบัญชีจากไฟล์ผ่าน POST /api/create-account/<role> (สิทธิ์ admin เช็คใน importAccounts)
// headers: คอลัมน์ที่ไฟล์ต้องมี ส่งมาจาก server เพราะ parse-rows.ts ลาก node:crypto มาด้วย import ใน client ไม่ได้
export function AccountImport({ role, headers }: { role: keyof typeof TEXT; headers: string[] }): React.JSX.Element {
  const text = TEXT[role];
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const form = e.currentTarget;
    setPending(true);
    setResult(null);
    try {
      const res = await fetch(`/api/create-account/${role}`, { method: "POST", body: new FormData(form) });
      const body = await res.json().catch(() => ({ message: "เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง" }));
      if (res.ok) {
        setResult({ ok: true, message: `นำเข้าแล้ว: เพิ่มใหม่ ${body.created} คน เขียนทับ ${body.overwritten} คน` });
        form.reset();
        // ให้ตารางรายชื่อโหลดใหม่
        router.refresh();
      } else {
        setResult({ ok: false, message: body.message ?? "นำเข้าไม่สำเร็จ", errors: body.errors });
      }
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  const errors = result?.errors ?? [];

  return (
    <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6">
      <h2 className="text-lg font-medium text-ink">นำเข้า{text.who}จากไฟล์</h2>
      <p className="text-secondary text-sm">
        รองรับ .csv .xlsx .xls ({text.sheets}) คอลัมน์ที่ต้องมี: {headers.join(", ")}
        <br />
        {text.who}ที่มีในระบบแล้ว ({text.match}) จะถูกเขียนทับ ถ้ามีแถวผิดจะไม่บันทึกทั้งไฟล์
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={`${role}-import-file`} className="sr-only">ไฟล์รายชื่อ{text.who}</label>
        <input
          id={`${role}-import-file`}
          type="file"
          name="file"
          accept=".csv,.xlsx,.xls"
          required
          disabled={pending}
          className="text-ink file:bg-gray-100 file:text-ink min-w-0 flex-1 text-sm file:mr-3 file:cursor-pointer file:border file:border-gray-400 file:px-4 file:py-2 hover:file:bg-gray-200"
        />
        <button
          type="submit"
          disabled={pending}
          className="bg-sidebar-active cursor-pointer px-4 py-2 font-medium text-white transition hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "กำลังนำเข้า..." : "นำเข้า"}
        </button>
      </div>

      {result && (
        <div role={result.ok ? "status" : "alert"} className={`text-sm ${result.ok ? "text-green-700" : "text-red-600"}`}>
          <p>{result.message}</p>
          {errors.length > 0 && (
            <ul className="mt-2 max-h-60 list-disc space-y-1 overflow-y-auto pl-5">
              {errors.slice(0, MAX_SHOWN_ERRORS).map((err) => (
                <li key={`${err.sheet}-${err.row}`}>
                  sheet &quot;{err.sheet}&quot; แถว {err.row}: {err.message}
                </li>
              ))}
              {errors.length > MAX_SHOWN_ERRORS && <li>และอีก {errors.length - MAX_SHOWN_ERRORS} แถว</li>}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
