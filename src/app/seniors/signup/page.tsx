"use client";

import { useRouter } from "next/navigation";
import "@/presentation/components/templates/seniors/seniors-auth-theme.css";
import { SeniorsAuthDrawer } from "@/presentation/components/templates/seniors/SeniorsAuthDrawer";

export default function SeniorsSignupPage() {
  const router = useRouter();

  return (
    <div className="sp-auth sp-auth-page">
      <SeniorsAuthDrawer
        open
        presentation="page"
        onClose={() => router.push("/seniors")}
        mode="signup"
        platformMode
        onRequestLogin={() => router.push("/seniors/login")}
      />
      <p className="sp-auth-muted py-4 text-center text-xs">
        <a href="/seniors/privacy" className="sp-auth-link underline hover:opacity-80">
          Parent Privacy Notice
        </a>
        {" · "}
        <a href="/seniors/privacy/students" className="sp-auth-link underline hover:opacity-80">
          Student Privacy Notice
        </a>
      </p>
    </div>
  );
}
