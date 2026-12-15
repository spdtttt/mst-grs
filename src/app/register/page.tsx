import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth/session";
import { ROLE_HOME } from "@/src/lib/domain";
import { Register } from "@/src/components/auth/register";
import { ResetOnNavigate } from "@/src/components/reset-on-navigate";

export const metadata: Metadata = { title: "สร้างบัญชีสำหรับคุณครู", alternates: { canonical: "/register" } };

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  return null;
}

export default function RegisterPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <ResetOnNavigate>
        <Register />
      </ResetOnNavigate>
    </>
  );
}
