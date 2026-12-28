import { NextResponse, type NextRequest } from "next/server";
import { AUTH_STUDENT_COOKIE } from "@/infrastructure/auth/auth-constants";
import { revokeStudentToken } from "@/infrastructure/auth/student-session-revocation";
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

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ ok: true });

  let role: string | undefined;
  try {
    const body = (await request.json()) as { role?: string };
    role = body.role?.trim();
  } catch {
    role = undefined;
  }

  if (!role || !isSeniorsRole(role) || role === "student") {
    const token = request.cookies.get(AUTH_STUDENT_COOKIE)?.value;
    if (token) {
      try {
        await revokeStudentToken(token);
      } catch {
        return NextResponse.json(
          { error: "Could not securely sign out. Please try again." },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }
    }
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
