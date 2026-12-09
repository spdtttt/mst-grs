"use client";
import { useState, type SubmitEvent } from "react";
import { saveOpenPeriodAction } from "@/src/app/admin/setting/actions";
import { inputField, labelClass } from "@/src/components/admin/prefix-select";
import type { OpenPeriod } from "@/src/lib/open-period";

// ฟอร์มตั้งช่วงวันที่เปิดระบบ: ค่าเก็บใน state ส่งไม่ผ่านแล้วค่าที่กรอกไว้ยังอยู่
export function OpenPeriodForm({ initial }: { initial: OpenPeriod | null }): React.JSX.Element {
  const [values, setValues] = useState<OpenPeriod>(initial ?? { openDate: "", closeDate: "" });
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPending(true);
    setResult(null);
    try {
      setResult(await saveOpenPeriodAction(values));
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 bg-white p-6">
      <h2 className="text-lg font-medium text-ink">ช่วงวันที่เปิดระบบ</h2>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="open-date" className={labelClass}>วันที่เปิดระบบ</label>
          <input
            id="open-date"
            name="openDate"
            type="date"
            required
            disabled={pending}
            value={values.openDate}
            onChange={(e) => setValues({ ...values, openDate: e.target.value })}
            className={inputField}
          />
        </div>
        <div>
          <label htmlFor="close-date" className={labelClass}>วันสุดท้ายที่เปิดระบบ</label>
          <input
            id="close-date"
            name="closeDate"
            type="date"
            required
            disabled={pending}
            min={values.openDate || undefined}
            value={values.closeDate}
            onChange={(e) => setValues({ ...values, closeDate: e.target.value })}
            className={inputField}
          />
        </div>
      </div>

      {result && (
        <p role={result.ok ? "status" : "alert"} className={`text-sm ${result.ok ? "text-status-green" : "text-red-600"}`}>
          {result.message}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="bg-sidebar-active cursor-pointer px-4 py-2 font-medium text-white transition hover:bg-topbar-strip focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "กำลังบันทึก..." : "บันทึก"}
        </button>
      </div>
    </form>
  );
}
