import { NextResponse } from "next/server";
import {
  SENIORS_ROLES,
  type SeniorsRole,
} from "@/infrastructure/auth/auth-constants";
import {
  clearSeniorsAuthTicketCookie,
  clearSeniorsJoinRequestSessionCookie,
  clearSeniorsOtpChallengeCookie,
  clearSeniorsSchoolCookie,
} from "@/infrastructure/auth/seniors-auth-session";
import {
  clearAdminSessionCookie,
  clearParentSessionCookie,
  clearSeniorsViewerCookie,
  clearStudentSessionCookie,
  clearTeacherSessionCookie,
} from "@/infrastructure/auth/session";

function isSeniorsRole(value: string): value is SeniorsRole {
  return (SENIORS_ROLES as readonly string[]).includes(value);
}

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true });

  let role: string | undefined;
  try {
    const body = (await request.json()) as { role?: string };
    role = body.role?.trim();
  } catch {
    role = undefined;
  }

  clearSeniorsOtpChallengeCookie(response);
  clearSeniorsAuthTicketCookie(response);
  clearSeniorsJoinRequestSessionCookie(response);
  clearSeniorsSchoolCookie(response);
  clearSeniorsViewerCookie(response);

  if (role && isSeniorsRole(role)) {
    switch (role) {
      case "student":
        clearStudentSessionCookie(response);
        break;
      case "parent":
        clearParentSessionCookie(response);
        break;
      case "teacher":
        clearTeacherSessionCookie(response);
        break;
      case "school-admin":
        clearAdminSessionCookie(response);
        break;
    }
    return response;
  }

  clearStudentSessionCookie(response);
  clearParentSessionCookie(response);
  clearTeacherSessionCookie(response);
  clearAdminSessionCookie(response);
  return response;
}
