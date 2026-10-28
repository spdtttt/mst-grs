"use client";
import { useState, type ReactNode, type SubmitEvent } from "react";
import { type Role } from "../lib/domain";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FaArrowRightToBracket } from "react-icons/fa6";

type steps = "selectRoles" | "fill";
const STEPS: steps[] = ["selectRoles", "fill"];

const ROLES: { value: Role; label: string; icon: ReactNode }[] = [
  {
    value: "student",
    label: "นักเรียน",
    icon: (
      <>
        <path d="M12 2 3 6l9 4 7-3.1V11h1.5V6z" />
        <circle cx="12" cy="11.5" r="3" />
        <path d="M5 21c0-3.3 3.1-5 7-5s7 1.7 7 5z" />
      </>
    ),
  },
  {
    value: "teacher",
    label: "คุณครู",
    icon: (
      <>
        <circle cx="6" cy="4.5" r="2" />
        <path d="M3.5 8h8.5v2H9v11H7v-6H6v6H4v-7H3.5z" />
        <path d="M11 3h10v11h-8v-2h6V5h-8z" />
      </>
    ),
  },
  {
    value: "academic",
    label: "ฝ่ายวัดผล",
    icon: (
      <path d="M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
    ),
  },
  {
    value: "admin",
    label: "ผู้ดูแลระบบ",
    icon: (
      <path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5z" />
    ),
  },
  {
    value: "manager",
    label: "ผู้บริหาร",
    icon: (
      <path d="M16.5 12c1.38 0 2.49-1.12 2.49-2.5S17.88 7 16.5 7 14 8.12 14 9.5s1.12 2.5 2.5 2.5zM9 11c1.66 0 3-1.34 3-3S10.66 5 9 5 6 6.34 6 8s1.34 3 3 3zm7.5 3c-1.83 0-5.5.92-5.5 2.75V19h11v-2.25c0-1.83-3.67-2.75-5.5-2.75zM9 13c-2.33 0-7 1.17-7 3.5V19h7v-2.25c0-.85.33-2.34 2.37-3.47C10.5 13.1 9.66 13 9 13z" />
    ),
  },
];

type Field = {
  label: string;
  placeholder: string;
  inputMode: "numeric" | "text";
  maxLength: number;
};

// maxLength 17 เผื่อผู้ใช้วางเลขบัตรที่มีขีดคั่น เช่น 1-2345-67890-12-3
const ID_CARD: Field = {
  label: "เลขบัตรประชาชน",
  placeholder: "กรอกเลขบัตรประชาชน 13 หลัก",
  inputMode: "numeric",
  maxLength: 17,
};

const password = (placeholder: string): Field => ({
  label: "รหัสผ่าน",
  placeholder,
  inputMode: "text",
  maxLength: 128,
});

const CREDENTIALS: Record<Role, { identifier: Field; password: Field }> = {
  student: {
    identifier: {
      label: "รหัสนักเรียน",
      placeholder: "กรอกรหัสนักเรียน 5 หลัก",
      inputMode: "numeric",
      maxLength: 5,
    },
    password: { ...ID_CARD, maxLength: 13 },
  },
  teacher: {
    identifier: ID_CARD,
    password: password("กรอกรหัสผ่านที่ตั้งไว้"),
  },
  academic: {
    identifier: ID_CARD,
    password: password("กรอกรหัสผ่านที่ตั้งไว้"),
  },
  manager: {
    identifier: {
      label: "ชื่อผู้ใช้งาน",
      placeholder: "กรอกชื่อผู้ใช้งานสำหรับผู้บริหาร",
      inputMode: "text",
      maxLength: 40,
    },
    password: password("กรอกรหัสผ่านสำหรับผู้บริหาร"),
  },
  admin: {
    identifier: ID_CARD,
    password: password("กรอกรหัสผ่านสำหรับผู้ดูแลระบบ"),
  },
};

const inputField =
  "max-w-full border outline-none focus:border-brand focus:shadow-[0_0_0_3px_#713cd115] bg-white  w-full border-gray-400 py-2.5 pr-10 pl-5 text-[#2F3038]";

const bg =
  "https://scontent.fbkk22-2.fna.fbcdn.net/v/t1.6435-9/60696240_1373159869502740_4681198174327537664_n.jpg?stp=dst-jpg_tt6&cstp=mx2048x1152&ctp=s2048x1152&_nc_cat=110&_nc_map=urlgen_bucketless&ccb=1-7&_nc_sid=cf85f3&_nc_eui2=AeF7MbmuC6VCAm37uORj5O9rFr1cF6cD6twWvVwXpwPq3D1uHAtVtK61nKsfUMSlvc09mcqdSnsqMZECwmJgCk_K&_nc_ohc=o5PnE2nmCRQQ7kNvwGofCUp&_nc_oc=AdpNxh3GuXxnW8RzShvYq-Aifcx3_bBP4YWKqniRPhnMdlBY64S6MEFPI9sXGU34cZ9wBVvokU6Yn4YccB25P5c5&_nc_zt=23&_nc_ht=scontent.fbkk22-2.fna&_nc_gid=YDMtGwvft11tkFHU9Dhl_A&_nc_ss=7b2a8&oh=00_AQPa6RUDgFa2qUivT7ihwJXyFD-dy0AHJ1C5XzlxrTcxmQ&oe=6B075896";

export default function Login({
  next = "/",
  initialRole = "student",
}: {
  next?: string;
  initialRole?: Role;
}) {
  const [role, setRole] = useState<Role>(initialRole);
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState<steps>("selectRoles");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const fields = CREDENTIALS[role];

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          role,
          identifier: form.get("identifier"),
          password: form.get("password"),
        }),
      });
      if (res.ok) {
        // ล้างฟอร์ม: Next เก็บหน้านี้ไว้ใน memory หลังเปลี่ยนหน้า ไม่ควรมีเลขบัตรหรือรหัสผ่านค้าง
        // ปุ่มยัง disabled ไว้ระหว่างเปลี่ยนหน้า
        formEl.reset();
        setVisible(false);
        router.replace(next);
        return;
      }
      const body = await res.json().catch(() => null);
      setError(
        res.status === 400
          ? "กรุณากรอกข้อมูลให้ครบถ้วน"
          : (body?.error ?? "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่"),
      );
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่");
    }
    setPending(false);
  }

  const dots = (
    <div className="mt-8 flex justify-center gap-2" aria-hidden="true">
      {STEPS.map((s) => (
        <span
          key={s}
          className={`size-2.5 rounded-full ${s === step ? "bg-brand" : "bg-gray-200"}`}
        />
      ))}
    </div>
  );

  return (
    <div className="font-noto min-h-screen flex justify-center items-center p-4 sm:px-[7.5vw] relative">
      {bg && (
        <Image
          src={bg}
          alt="MST Background"
          fill
          className="-z-10 object-cover opacity-75"
        />
      )}

      {/* สัดส่วนตามแบบ: กล่องสูง ~82% และกว้าง ~85% ของหน้าจอ */}
      <div className="bg-white/90 rounded-3xl shadow-xl w-full min-h-[82vh] lg:h-[82vh] flex overflow-hidden">
        {step === "selectRoles" ? (
          <div className="flex-1 flex flex-col justify-center overflow-y-auto px-6 py-12 sm:px-16">
            <div className="mx-auto w-full max-w-4xl">
              <div className="flex flex-col text-center gap-4">
                <h1 className="text-2xl sm:text-3xl font-semibold">
                  เลือกสถานะผู้ใช้งาน หรือ บทบาทของคุณ
                </h1>
                <p className="text-gray-400 sm:text-lg">
                  เลือกบทบาทที่ต้องการใช้งาน แล้วกดดำเนินการต่อเพื่อเข้าสู่ระบบ
                </p>
              </div>

              <div
                role="radiogroup"
                aria-label="บทบาทผู้ใช้งาน"
                className="mt-15 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8"
              >
                {ROLES.map((r) => (
                  <label
                    key={r.value}
                    className="relative aspect-square cursor-pointer rounded-xl border-2 border-transparent bg-white shadow-[0_2px_12px_rgba(0,0,0,0.08)] flex flex-col items-center justify-center gap-3 text-gray-400 transition-colors hover:text-gray-500 has-checked:border-brand has-checked:border-3 has-checked:bg-[#e8deee] has-checked:text-brand has-focus-visible:ring-2 has-focus-visible:ring-brand has-focus-visible:ring-offset-2"
                  >
                    <input
                      type="radio"
                      name="role"
                      value={r.value}
                      checked={role === r.value}
                      onChange={() => setRole(r.value)}
                      className="sr-only"
                    />
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      className="size-10 sm:size-14 md:size-16"
                    >
                      {r.icon}
                    </svg>
                    <span className="text-lg font-medium">{r.label}</span>
                  </label>
                ))}
              </div>

              <div className="mt-15 sm:mt-30 flex justify-center">
                <button
                  type="button"
                  onClick={() => setStep("fill")}
                  className="flex items-center group gap-4 bg-brand px-8 cursor-pointer py-3 text-xl text-white transition-colors hover:bg-brand/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                >
                  ดำเนินการต่อ
                  <FaArrowRightToBracket className="group-hover:translate-x-2 duration-200" />
                </button>
              </div>
              {dots}
            </div>
          </div>
        ) : (
          <>
            {/* ฝั่งซ้าย: รูปภาพ (มุมโค้งได้จาก overflow-hidden ของกล่อง) */}
            <div className="relative hidden w-[65%] lg:block">
              <Image
                src="https://scontent.fbkk22-7.fna.fbcdn.net/v/t1.6435-9/60477784_1373159512836109_3187445730310619136_n.jpg?stp=dst-jpg_tt6&cstp=mx2048x1152&ctp=s2048x1152&_nc_cat=110&_nc_map=urlgen_bucketless&ccb=1-7&_nc_sid=cf85f3&_nc_eui2=AeGJB3AVc1BqrsvObXDn-3hL3aKslOvHYaPdoqyU68dho3nXLDuCoY9x5tB0tM03wqc7wu1OusGRNT2Zcirz2O34&_nc_ohc=hrOeF4s6G2AQ7kNvwGUy3sJ&_nc_oc=Adq3n__lS_4X3pcShrdRr-cdczB5oqrJPwO3PCpMPckUA7ZYnZZQHIJe8jbhy_X8ZISxl8IfQgvNXPXX6VcVOfgN&_nc_zt=23&_nc_ht=scontent.fbkk22-7.fna&_nc_gid=FbLNDJ6JjwVuS0NITI4nPQ&_nc_ss=7b2a8&oh=00_AQO_pM5p60E-GozYY3OTK9XpKzc2oPJ64nvvDM2XlPKJtg&oe=6B07C81D"
                alt="MST View"
                fill
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>

            {/* ฝั่งขวา: ฟอร์ม */}
            <div className="flex w-full flex-col overflow-y-auto bg-white p-6 sm:px-10 lg:w-[35%]">
              {/* role เดิมยังถูกเลือกไว้ กลับไปแล้วกดดำเนินการต่อได้ทันที; ซ่อนรหัสผ่านคืนเผื่อเปิดค้างไว้ */}
              <button
                type="button"
                onClick={() => {
                  setVisible(false);
                  setStep("selectRoles");
                }}
                className="-ml-2 flex w-fit cursor-pointer items-center gap-1 rounded-md px-2 py-2 text-sm text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-5"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
                ย้อนกลับ
              </button>

              <div className="mt-4 flex items-center gap-5">
                <div className="h-10 w-10">
                  <Image
                    src="/icon.png"
                    alt="MST Logo"
                    width={40}
                    height={40}
                  />
                </div>
                <span className="text-2xl font-bold text-brand">MST GRS</span>
              </div>

              <div className="mt-10 flex flex-1 flex-col">
                <h1 className="text-2xl font-semibold text-gray-900">
                  เข้าสู่ระบบในฐานะ
                  {role === "student"
                    ? "นักเรียน"
                    : role === "teacher"
                      ? "คุณครู"
                      : role === "academic"
                        ? "ฝ่ายวัดผล"
                        : role === "admin"
                          ? "ผู้ดูแลระบบ"
                          : "ผู้บริหาร"}
                </h1>

                <form
                  onSubmit={handleSubmit}
                  className="mt-10 flex flex-1 flex-col space-y-5"
                >
                  <input type="hidden" name="role" value={role} />
                  <input type="hidden" name="next" value={next} />

                  <div>
                    <label
                      htmlFor="identifier"
                      className="mb-2 ml-3 block text-sm text-gray-800"
                    >
                      {fields.identifier.label}
                    </label>
                    <input
                      id="identifier"
                      name="identifier"
                      type="text"
                      autoComplete="username"
                      required
                      autoFocus
                      placeholder={fields.identifier.placeholder}
                      inputMode={fields.identifier.inputMode}
                      maxLength={fields.identifier.maxLength}
                      className={inputField}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="mb-2 ml-3 block text-sm text-gray-800"
                    >
                      {fields.password.label}
                    </label>
                    <div className="relative">
                      <input
                        id="password"
                        name="password"
                        type={visible ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        placeholder={fields.password.placeholder}
                        inputMode={fields.password.inputMode}
                        maxLength={fields.password.maxLength}
                        className={inputField}
                      />
                      <button
                        type="button"
                        onClick={() => setVisible(!visible)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-700"
                        aria-label={visible ? "Hide password" : "Show password"}
                      >
                        <svg
                          className="h-5 w-5"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path d="M12 5C7 5 2.7 8.1 1 12c1.7 3.9 6 7 11 7s9.3-3.1 11-7c-1.7-3.9-6-7-11-7zm0 11.5a4.5 4.5 0 110-9 4.5 4.5 0 010 9zm0-7a2.5 2.5 0 100 5 2.5 2.5 0 000-5z" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  { role === "teacher" && (
                    <Link href="/register" className="text-brand text-md font-semibold cursor-pointer hover:underline">
                      สร้างบัญชีสำหรับคุณครู
                    </Link>
                  )}

                  {error && (
                    <p role="alert" className="ml-3 text-sm text-red-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={pending}
                    className="mt-auto w-full bg-brand py-3 font-medium text-white transition hover:bg-brand/90 cursor-pointer disabled:cursor-wait disabled:opacity-70"
                  >
                    {pending ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
                  </button>
                </form>
              </div>

              {dots}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
