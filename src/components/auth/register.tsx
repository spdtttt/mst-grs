"use client";
import { useState, type SubmitEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { registerTeacherAction } from "@/src/app/register/actions";
import { redirect } from "next/navigation";
import Select from "react-select";
import { IoEye, IoEyeOff } from "react-icons/io5";
import bg from "@/public/60477784_1373159512836109_3187445730310619136_n.jpg";
import modalBg from "@/public/932838994_3017008585319113_1631878512888300291_n.jpg";

const inputField =
  "max-w-full border outline-none focus:border-brand focus:shadow-[0_0_0_3px_#713cd115] bg-white  w-full border-gray-400 py-2.5 pr-10 pl-5 text-[#2F3038]";

const prefixOptions = ["นาย", "นาง", "นางสาว", "ว่าที่ร้อยตรี"].map(
  (prefix) => ({
    value: prefix,
    label: prefix,
  }),
);

export const Register = () => {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [values, setValues] = useState({
    citizenId: "",
    namePrefix: "",
    firstName: "",
    lastName: "",
    password: "",
  });

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await registerTeacherAction(values);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      // ล้างรหัสผ่านออกจาก state: ไม่ต้องค้างไว้ในหน้าหลังลงทะเบียนเสร็จ
      setValues((current) => ({ ...current, password: "" }));
      setDone(true);
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen flex justify-center items-center p-4 sm:px-[7.5vw] relative">
      <Image
          src={bg}
          alt="MST Background"
          fill
          className="-z-10 object-cover opacity-75"
      />

      {/* ฝั่งซ้าย: รูปภาพ (มุมโค้งได้จาก overflow-hidden ของกล่อง) */}
      <div className="bg-white/90 rounded-3xl shadow-xl w-full min-h-[82vh] lg:h-[82vh] flex overflow-hidden">
        <div className="relative hidden w-[65%] lg:block">
          <Image
            src={modalBg}
            alt="MST View"
            fill
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>

        {/* ฝั่งขวา: ฟอร์ม */}
        <div className="flex w-full flex-col overflow-y-auto bg-white p-6 sm:px-10 lg:w-[35%]">
          <button
            type="button"
            onClick={() => {
              setVisible(false);
              redirect("/");
            }}
            className="-ml-2 flex w-fit cursor-pointer items-center gap-1 px-2 py-2 text-sm text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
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
              <Image src="/icon.png" alt="MST Logo" width={40} height={40} />
            </div>
            <span className="text-2xl font-bold text-brand">MST GRS</span>
          </div>

          <div className="mt-5 flex flex-1 flex-col">
            <h1 className="text-2xl font-semibold text-gray-900">
              สร้างบัญชีสำหรับคุณครู
            </h1>

            <form
              onSubmit={handleSubmit}
              className="mt-7 flex flex-1 flex-col space-y-5"
            >
              <div className="mb-4 block text-gray-800">
                <label
                  htmlFor="identifier"
                  className="mb-2 ml-3 block text-sm text-gray-800"
                >
                  เลขบัตรประชาชน
                </label>
                <input
                  id="identifier"
                  name="identifier"
                  autoComplete="username"
                  required
                  autoFocus
                  placeholder="กรอกเลขบัตรประชาชน 13 หลัก"
                  inputMode="text"
                  maxLength={13}
                  type="text"
                  value={values.citizenId}
                  onChange={(e) =>
                    setValues({ ...values, citizenId: e.target.value })
                  }
                  className={inputField}
                />
              </div>

              <div className="mb-4 block text-gray-800">
                <label
                  htmlFor="prefix"
                  className="mb-2 ml-3 block text-sm text-gray-800"
                >
                  คำนำหน้าชื่อ
                </label>
                <Select
                  inputId="register-prefix"
                  instanceId="register-prefix"
                  name="name_prefix"
                  required
                  isSearchable={false}
                  isDisabled={pending}
                  placeholder="เลือกคำนำหน้า"
                  className="mt-2"
                  options={prefixOptions}
                  value={
                    prefixOptions.find(
                      (option) => option.value === values.namePrefix,
                    ) ?? null
                  }
                  onChange={(option) =>
                    setValues((current) => ({
                      ...current,
                      namePrefix: option?.value ?? "",
                    }))
                  }
                  styles={{
                    control: (base, state) => ({
                      ...base,
                      minHeight: 46,
                      borderRadius: 0,
                      paddingLeft: 7,
                      borderColor: state.isFocused
                        ? "var(--color-brand)"
                        : "var(--color-gray-400)",
                      "&:hover": { borderColor: "var(--color-brand)" },
                    }),
                  }}
                  theme={(theme) => ({
                    ...theme,
                    colors: {
                      ...theme.colors,
                      primary: "var(--color-brand)",
                      primary25: "var(--color-brand-soft)",
                      primary50: "var(--color-brand-soft)",
                      neutral80: "var(--color-ink)",
                    },
                  })}
                />
              </div>

              <div className="mb-4 grid gap-4 sm:grid-cols-2 text-gray-800">
                <div>
                  <label
                    htmlFor="firstName"
                    className="mb-2 ml-3 block text-sm text-gray-800"
                  >
                    ชื่อ
                  </label>
                  <input
                    id="firstName"
                    name="firstName"
                    autoComplete="given-name"
                    required
                    placeholder="กรอกชื่อจริง"
                    inputMode="text"
                    maxLength={128}
                    type="text"
                    className={inputField}
                    value={values.firstName}
                    onChange={(e) =>
                      setValues({ ...values, firstName: e.target.value })
                    }
                  />
                </div>
                <div className="">
                  <label
                    htmlFor="lastName"
                    className="mb-2 ml-3 block text-sm text-gray-800"
                  >
                    นามสกุล
                  </label>
                  <input
                    id="lastName"
                    name="lastName"
                    autoComplete="family-name"
                    required
                    placeholder="กรอกนามสกุล"
                    inputMode="text"
                    maxLength={128}
                    type="text"
                    className={inputField}
                    value={values.lastName}
                    onChange={(e) =>
                      setValues({ ...values, lastName: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="mb-4 block text-gray-800">
                <label
                  htmlFor="password"
                  className="mb-2 ml-3 block text-sm text-gray-800"
                >
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    required
                    placeholder="อย่างน้อย 8 ตัว"
                    inputMode="text"
                    maxLength={128}
                    type={visible ? "text" : "password"}
                    className={inputField}
                    value={values.password}
                    onChange={(e) =>
                      setValues({ ...values, password: e.target.value })
                    }
                  />
                  <button
                    type="button"
                    aria-label={visible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    aria-pressed={visible}
                    onClick={() => setVisible(!visible)}
                    className="absolute right-3 cursor-pointer top-1/2 -translate-y-1/2 rounded p-1 text-secondary focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {visible ? <IoEye size={20} /> : <IoEyeOff size={20} />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="ml-3 text-sm text-red-600">
                  {error}
                </p>
              )}

              {done && (
                <p role="status" className="ml-3 text-sm text-green-700">
                  ลงทะเบียนสำเร็จ{" "}
                  <Link href="/login" className="font-semibold text-brand hover:underline">
                    ไปหน้าเข้าสู่ระบบ
                  </Link>
                </p>
              )}

              <button
                type="submit"
                disabled={pending || done}
                className="mt-auto w-full bg-brand py-3 font-medium text-white transition hover:bg-brand/90 cursor-pointer disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "กำลังสร้างบัญชี..." : "สร้างบัญชี"}
              </button>

              {/* PDPA ม.23: ต้องแจ้งก่อนหรือขณะเก็บข้อมูล เปิดแท็บใหม่: ข้อมูลที่กรอกค้างไว้ไม่หาย */}
              <p className="text-center text-sm text-gray-500">
                ระบบใช้ข้อมูลส่วนบุคคลของคุณตาม{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  prefetch={false}
                  className="inline-block font-medium text-brand underline hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  นโยบายความเป็นส่วนตัว
                </Link>
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
