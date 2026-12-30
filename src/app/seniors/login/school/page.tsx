import { Suspense } from "react";
import "@/presentation/components/templates/seniors/seniors-auth-theme.css";
import { SeniorsRoleLoginPage } from "@/presentation/components/templates/seniors/SeniorsRoleLoginPage";

export default function SeniorsSchoolLoginPage() {
  return (
    <Suspense fallback={<div className="sp-auth sp-auth-page min-h-screen" />}>
      <SeniorsRoleLoginPage role="school-admin" platformMode />
    </Suspense>
  );
}
