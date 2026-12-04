import type { User } from "../../lib/auth";
import LogoutButton from "../auth/logout-button";

export default function ManageStudent({ user }: { user: User }) {
  return (
    <main className="font-noto mx-auto w-full max-w-5xl p-6 sm:p-10">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-gray-500">จัดการนักเรียนใหม่</p>
          <h1 className="text-2xl font-semibold">{user.fullName}</h1>
        </div>
        <LogoutButton />
      </header>
    </main>
  );
}
