import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { computeExamGrade, roundPercent, summarizeAttendance } from "@/domain/seniors/exam-results";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const [results, attendance] = await Promise.all([
    prisma.seniorsExamResult.findMany({
      where: {
        tenantId: auth.tenantId,
        studentId: auth.session.userId,
        status: "published",
      },
      include: {
        exam: {
          select: { id: true, title: true, examAt: true, className: true },
        },
      },
      orderBy: [{ exam: { examAt: "desc" } }, { subject: "asc" }],
    }),
    prisma.seniorsAttendance.findMany({
      where: { tenantId: auth.tenantId, studentId: auth.session.userId },
      select: { status: true },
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
      publishedAt: r.publishedAt?.toISOString() ?? null,
    });
  }

  return NextResponse.json({
    exams: [...byExam.values()].map((g) => ({
      ...g,
      percentage: roundPercent(g.totalObtained, g.totalMax),
      overallGrade: computeExamGrade(g.totalObtained, g.totalMax),
    })),
    attendance: summarizeAttendance(attendance),
  });
}
