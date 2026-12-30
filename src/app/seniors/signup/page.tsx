"use client";

import { useRouter } from "next/navigation";
import { SeniorsAuthDrawer } from "@/presentation/components/templates/seniors/SeniorsAuthDrawer";

export default function SeniorsSignupPage() {
  const router = useRouter();

  return (
    <>
      <SeniorsAuthDrawer
        open
        presentation="page"
        onClose={() => router.push("/seniors")}
        mode="signup"
        platformMode
        onRequestLogin={() => router.push("/seniors/login")}
      />
      <p className="py-4 text-center text-xs text-neutral-500">
        <a href="/seniors/privacy" className="underline hover:text-neutral-800">
          Parent Privacy Notice
        </a>
        {" · "}
        <a href="/seniors/privacy/students" className="underline hover:text-neutral-800">
          Student Privacy Notice
        </a>
      </p>
    </>
  );
}
