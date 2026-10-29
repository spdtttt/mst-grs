"use client";
import { useState, type SubmitEvent } from "react";
import Image from "next/image";
import { redirect } from "next/navigation";
import Select from "react-select";
import { IoEye, IoEyeOff } from "react-icons/io5";
import Swal from "sweetalert2";

const inputField =
  "max-w-full border outline-none focus:border-brand focus:shadow-[0_0_0_3px_#713cd115] bg-white  w-full border-gray-400 py-2.5 pr-10 pl-5 text-[#2F3038]";

const bg =
  "https://scontent.fbkk22-2.fna.fbcdn.net/v/t1.6435-9/60696240_1373159869502740_4681198174327537664_n.jpg?stp=dst-jpg_tt6&cstp=mx2048x1152&ctp=s2048x1152&_nc_cat=110&_nc_map=urlgen_bucketless&ccb=1-7&_nc_sid=cf85f3&_nc_eui2=AeF7MbmuC6VCAm37uORj5O9rFr1cF6cD6twWvVwXpwPq3D1uHAtVtK61nKsfUMSlvc09mcqdSnsqMZECwmJgCk_K&_nc_ohc=o5PnE2nmCRQQ7kNvwGofCUp&_nc_oc=AdpNxh3GuXxnW8RzShvYq-Aifcx3_bBP4YWKqniRPhnMdlBY64S6MEFPI9sXGU34cZ9wBVvokU6Yn4YccB25P5c5&_nc_zt=23&_nc_ht=scontent.fbkk22-2.fna&_nc_gid=YDMtGwvft11tkFHU9Dhl_A&_nc_ss=7b2a8&oh=00_AQPa6RUDgFa2qUivT7ihwJXyFD-dy0AHJ1C5XzlxrTcxmQ&oe=6B075896";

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
  const [values, setValues] = useState({
    citizenId: "",
    namePrefix: "",
    firstName: "",
    lastName: "",
    password: "",
  });

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/teacher-register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          namePrefix: values.namePrefix,
          firstName: values.firstName,
          lastName: values.lastName,
          citizenId: values.citizenId,
          password: values.password,
        }),
      });

      if (res.ok) {
        setValues({
          citizenId: "",
          namePrefix: "",
          firstName: "",
          lastName: "",
          password: "",
        });
        setVisible(false);
        Swal.fire({
          title: "สร้างบัญชีสำเร็จ",
          icon: "success",
          text: "สามารถเข้าสู่ระบบด้วยรหัสผ่านที่ตั้งไว้ได้เลย",
        })
        return;
      }

      const body = await res.json().catch(() => null);
      setError(
        res.status === 400
          ? body?.error
          : "สร้างบัญชีไม่สำเร็จ กรุณาลองใหม่",
      );
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่");
    } finally {
      setPending(false);
    }
  }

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

      {/* ฝั่งซ้าย: รูปภาพ (มุมโค้งได้จาก overflow-hidden ของกล่อง) */}
      <div className="bg-white/90 rounded-3xl shadow-xl w-full min-h-[82vh] lg:h-[82vh] flex overflow-hidden">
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
          <button
            type="button"
            onClick={() => {
              setVisible(false);
              redirect("/");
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

              <button
                type="submit"
                disabled={pending}
                className="mt-auto w-full bg-brand py-3 font-medium text-white transition hover:bg-brand/90 cursor-pointer disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "กำลังสร้างบัญชี..." : "สร้างบัญชี"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
