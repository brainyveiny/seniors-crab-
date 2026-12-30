import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { computeExamGrade, roundPercent, summarizeAttendance } from "@/domain/seniors/exam-results";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireParentApi } from "@/infrastructure/seniors/seniors-api-auth";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireParentApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const links = await prisma.seniorsParentChild.findMany({
    where: { tenantId: auth.tenantId, parentId: auth.session.userId },
    select: {
      studentId: true,
      student: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  if (links.length === 0) {
    return NextResponse.json({ children: [], selectedChild: null, exams: [], attendance: null, observations: [], school: null });
  }

  const requestedChildId = request.nextUrl.searchParams.get("childId")?.trim() || "";
  const selectedLink = requestedChildId
    ? links.find((l) => l.studentId === requestedChildId)
    : links[0];

  if (!selectedLink) {
    return NextResponse.json(
      { error: "You can only view report cards for your linked child" },
      { status: 403 },
    );
  }

  const childId = selectedLink.studentId;
  const [tenant, settings, profile, results, attendance, observations] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: { platformName: true, brandColor: true },
    }),
    prisma.seniorsSchoolSettings.findUnique({
      where: { tenantId: auth.tenantId },
      select: { logoUrl: true },
    }),
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId: auth.tenantId, studentId: childId },
      select: { rollNumber: true, classId: true },
    }),
    prisma.seniorsExamResult.findMany({
      where: {
        tenantId: auth.tenantId,
        studentId: childId,
        status: "published",
      },
      include: {
        exam: { select: { id: true, title: true, examAt: true, className: true } },
      },
      orderBy: [{ exam: { examAt: "desc" } }, { subject: "asc" }],
    }),
    prisma.seniorsAttendance.findMany({
      where: { tenantId: auth.tenantId, studentId: childId },
      select: { status: true },
    }),
    prisma.seniorsTeacherObservation.findMany({
      where: { tenantId: auth.tenantId, studentId: childId },
      select: {
        id: true,
        teacherName: true,
        subjectName: true,
        kind: true,
        body: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const byExam = new Map<
    string,
    {
      examId: string;
      title: string;
      examAt: string;
      className: string;
      totalObtained: number;
      totalMax: number;
      absentCount: number;
      subjects: Array<{
        id: string;
        subject: string;
        marksObtained: number;
        maxMarks: number;
        isAbsent: boolean;
        grade: string;
        remarks: string;
        enteredByName: string;
        publishedAt: string | null;
      }>;
    }
  >();

  for (const r of results) {
    let group = byExam.get(r.examId);
    if (!group) {
      group = {
        examId: r.examId,
        title: r.exam.title,
        examAt: r.exam.examAt.toISOString(),
        className: r.exam.className,
        totalObtained: 0,
        totalMax: 0,
        absentCount: 0,
        subjects: [],
      };
      byExam.set(r.examId, group);
    }
    if (r.isAbsent) {
      group.absentCount += 1;
    } else {
      group.totalObtained += r.marksObtained;
      group.totalMax += r.maxMarks;
    }
    group.subjects.push({
      id: r.id,
      subject: r.subject,
      marksObtained: r.marksObtained,
      maxMarks: r.maxMarks,
      isAbsent: r.isAbsent,
      grade: r.isAbsent ? "AB" : r.grade || computeExamGrade(r.marksObtained, r.maxMarks, false),
      remarks: r.remarks,
      enteredByName: r.enteredByName,
      publishedAt: r.publishedAt?.toISOString() ?? null,
    });
  }

  const childClass = profile?.classId
    ? await prisma.seniorsClass.findFirst({
        where: { id: profile.classId, tenantId: auth.tenantId },
        select: { name: true },
      })
    : null;

  return NextResponse.json({
    school: {
      name: tenant?.platformName || "School",
      logoUrl: settings?.logoUrl || "",
      brandColor: tenant?.brandColor || "",
    },
    children: links.map((l) => ({ id: l.studentId, fullName: l.student.fullName })),
    selectedChild: {
      id: childId,
      fullName: selectedLink.student.fullName,
      rollNumber: profile?.rollNumber || "",
      className: childClass?.name || "",
    },
    exams: [...byExam.values()].map((g) => ({
      ...g,
      percentage: roundPercent(g.totalObtained, g.totalMax),
      overallGrade: computeExamGrade(g.totalObtained, g.totalMax),
    })),
    attendance: summarizeAttendance(attendance),
    observations: observations.map((o) => ({
      ...o,
      createdAt: o.createdAt.toISOString(),
    })),
  });
}
