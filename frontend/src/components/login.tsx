"use client"
import { useState, type ReactNode } from "react";
import { type Role } from "../lib/domain";
import Image from "next/image";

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
        label: "ครู",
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
        label: "ฝ่ายวิชาการ",
        icon: (
            <path d="M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
        ),
    },
    {
        value: "admin",
        label: "ผู้ดูแลระบบ",
        icon: <path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5z" />,
    },
    {
        value: "manager",
        label: "ผู้บริหาร",
        icon: (
            <path d="M16.5 12c1.38 0 2.49-1.12 2.49-2.5S17.88 7 16.5 7 14 8.12 14 9.5s1.12 2.5 2.5 2.5zM9 11c1.66 0 3-1.34 3-3S10.66 5 9 5 6 6.34 6 8s1.34 3 3 3zm7.5 3c-1.83 0-5.5.92-5.5 2.75V19h11v-2.25c0-1.83-3.67-2.75-5.5-2.75zM9 13c-2.33 0-7 1.17-7 3.5V19h7v-2.25c0-.85.33-2.34 2.37-3.47C10.5 13.1 9.66 13 9 13z" />
        ),
    },
];

const bg = "https://scontent.fbkk22-2.fna.fbcdn.net/v/t1.6435-9/60696240_1373159869502740_4681198174327537664_n.jpg?stp=dst-jpg_tt6&cstp=mx2048x1152&ctp=s2048x1152&_nc_cat=110&_nc_map=urlgen_bucketless&ccb=1-7&_nc_sid=cf85f3&_nc_eui2=AeF7MbmuC6VCAm37uORj5O9rFr1cF6cD6twWvVwXpwPq3D1uHAtVtK61nKsfUMSlvc09mcqdSnsqMZECwmJgCk_K&_nc_ohc=o5PnE2nmCRQQ7kNvwGofCUp&_nc_oc=AdpNxh3GuXxnW8RzShvYq-Aifcx3_bBP4YWKqniRPhnMdlBY64S6MEFPI9sXGU34cZ9wBVvokU6Yn4YccB25P5c5&_nc_zt=23&_nc_ht=scontent.fbkk22-2.fna&_nc_gid=YDMtGwvft11tkFHU9Dhl_A&_nc_ss=7b2a8&oh=00_AQPa6RUDgFa2qUivT7ihwJXyFD-dy0AHJ1C5XzlxrTcxmQ&oe=6B075896"

export default function Login({
    next = "/",
    initialRole = "student",
}: {
    next?: string;
    initialRole?: Role;
}) {
    const [role, setRole] = useState<Role>(initialRole);
    const [visible, setVisible] = useState(false);
    const [step, setStep] = useState<steps>("selectRoles")

    return (
        <div 
            className="font-noto min-h-screen flex justify-center items-center p-4 sm:px-[7.5vw] relative"
        >
            { bg && <Image src={bg} alt="" fill className="-z-10 object-cover" /> }

            {/* สัดส่วนตามแบบ: กล่องสูง ~82% และกว้าง ~85% ของหน้าจอ */}
            <div className="bg-white/90 rounded-3xl shadow-xl w-full min-h-[82vh] flex flex-col justify-center px-6 py-12 sm:px-16">
                <div className="mx-auto w-full max-w-4xl">
                {step === "selectRoles" ? (
                    <>
                        <div className="flex flex-col text-center gap-4">
                            <h1 className="text-2xl sm:text-3xl font-semibold">เลือกสถานะผู้ใช้งาน หรือ บทบาทของคุณ</h1>
                            <p className="text-gray-400 sm:text-lg">เลือกบทบาทที่ต้องการใช้งาน แล้วกดดำเนินการต่อเพื่อเข้าสู่ระบบ</p>
                        </div>

                        <div role="radiogroup" aria-label="บทบาทผู้ใช้งาน" className="mt-15 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8">
                            {ROLES.map((r) => (
                                <label
                                    key={r.value}
                                    className="relative aspect-square cursor-pointer rounded-xl border-2 border-transparent bg-white shadow-[0_2px_12px_rgba(0,0,0,0.08)] flex flex-col items-center justify-center gap-3 text-gray-400 transition-colors hover:text-gray-500 has-checked:border-brand has-checked:border-3 has-checked:bg-brand/10 has-checked:text-brand has-focus-visible:ring-2 has-focus-visible:ring-brand has-focus-visible:ring-offset-2"
                                >
                                    <input
                                        type="radio"
                                        name="role"
                                        value={r.value}
                                        checked={role === r.value}
                                        onChange={() => setRole(r.value)}
                                        className="sr-only"
                                    />
                                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-10 sm:size-14 md:size-16">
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
                                className="rounded-full bg-brand px-12 cursor-pointer py-3 text-xl text-white transition-colors hover:bg-brand/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                            >
                                ดำเนินการต่อ
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="flex flex-col items-center gap-6 text-center">
                        <h1 className="text-2xl sm:text-3xl font-semibold">
                            เข้าสู่ระบบในฐานะ{ROLES.find((r) => r.value === role)?.label}
                        </h1>
                        <button type="button" onClick={() => setStep("selectRoles")} className="text-brand underline">
                            ย้อนกลับไปเลือกบทบาท
                        </button>
                    </div>
                )}

                <div className="mt-8 flex justify-center gap-2" aria-hidden="true">
                    {STEPS.map((s) => (
                        <span key={s} className={`size-2.5 rounded-full ${s === step ? "bg-brand" : "bg-gray-200"}`} />
                    ))}
                </div>
                </div>
            </div>
        </div>
    );
}
