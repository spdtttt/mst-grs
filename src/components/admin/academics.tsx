import type { User } from "@/src/lib/auth/session";

export default function Academics({ user }: { user: User }) {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">รายชื่อฝ่ายวัดผล</p>
      </header>
    </main>
  );
}
