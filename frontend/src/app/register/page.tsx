import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth";
import { Register } from "@/src/components/register";

async function RedirectIfSignedIn() {
  if (await getCurrentUser()) redirect("/");
  return null;
}

export default function RegisterPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <Register />
    </>
  );
}
