import { Suspense } from "react";
import { redirect } from "next/navigation";
import Login from "@/src/components/auth/login";
import { getCurrentUser } from "@/src/lib/auth/session";
import { ROLE_HOME } from "@/src/lib/domain";

// เข้าสู่ระบบค้างไว้ (session ยังไม่เกิน 7 วัน) ไม่ต้อง login ซ้ำ
async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  return null;
}

const LoginPage = () => {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <Login />
    </>
  );
};

export default LoginPage;