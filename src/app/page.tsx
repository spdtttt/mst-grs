import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth/session";
import { ROLE_HOME } from "@/src/lib/domain";

export default function Home() {
  return (
    <Suspense fallback={<p className="p-8 text-gray-400">กำลังโหลด...</p>}>
      <RedirectToRoleHome />
    </Suspense>
  );
}

async function RedirectToRoleHome() {
  const user = await getCurrentUser();
  return redirect(user ? ROLE_HOME[user.role] : "/login");
}
