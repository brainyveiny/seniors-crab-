import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSeniorsActivationLink } from "@/infrastructure/seniors/seniors-invitations";
import {
  listSuspendedUserIds,
  ManageableSchoolUserNotFoundError,
  reactivateSchoolUser,
  resetSchoolUserCredentials,
  suspendSchoolUser,
} from "@/infrastructure/seniors/seniors-user-status";
import { FeatureNotSetUpError } from "@/infrastructure/seniors/seniors-optional-table";
import { SessionRevocationStoreError } from "@/infrastructure/auth/seniors-session-versions";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  approveSeniorsJoinRequest,
  rejectSeniorsJoinRequest,
} from "@/infrastructure/seniors/seniors-join-requests";
import {
  InvalidStudentClassError,
  bulkCreateParents,
  bulkCreateStudents,
  bulkCreateTeachers,
  createAnnouncement,
  createSchoolExam,
  createSchoolClass,
  createSchoolSubject,
  createSchoolUser,
  deleteAnnouncement,
  deleteAnnouncements,
  deleteSchoolClass,
  deleteSchoolClasses,
  deleteSchoolExam,
  deleteSchoolExams,
  deleteSchoolSubject,
  addAssignmentToTeachers,
  deleteSchoolUser,
  deleteSchoolUsers,
  moveStudentsToClass,
  promoteClassStudents,
  setTeacherAssignments,
  setParentChildren,
  unlinkParentChild,
  updateAnnouncement,
  updateAnnouncementsAudience,
  updateSchoolClass,
  updateSchoolClassesBoard,
  updateSchoolExam,
  updateSchoolExamsClass,
  updateSchoolSubject,
  updateSchoolUser,
  upsertSchoolSettings,
} from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { loadContentOversight } from "@/application/seniors/role-server";
import { revalidateTag } from "next/cache";
import { seniorsTenantShellCacheTag } from "@/application/tenant/tenant-server";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    return await readAdminSection(request, context);
  } catch (error) {
    if (error instanceof FeatureNotSetUpError || error instanceof SessionRevocationStoreError) {
      return NextResponse.json({ error: "Account services are temporarily unavailable." }, { status: 503 });
    }
    throw error;
  }
}

async function readAdminSection(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const section = request.nextUrl.searchParams.get("section") || "teachers";
  const prisma = getPrismaClient();

  if (section === "teachers") {
    const [teachers, classes, subjects, suspended] = await Promise.all([
      prisma.platformUser.findMany({
        where: { tenantId: auth.tenantId, userType: "teacher" },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          joinedAt: true,
          lastLoginAt: true,
          passwordHash: true,
          seniorsTeacherAssignments: {
            where: {
              tenantId: auth.tenantId,
              class: { tenantId: auth.tenantId },
              subject: { tenantId: auth.tenantId },
            },
            include: {
              class: { select: { id: true, name: true, section: true } },
              subject: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.seniorsClass.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.seniorsSubject.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, classId: true },
      }),
      listSuspendedUserIds(auth.tenantId),
    ]);
    return NextResponse.json({
      teachers: teachers.map((t) => ({
        id: t.id,
        fullName: t.fullName,
        email: t.email,
        phone: t.phone,
        joinedAt: t.joinedAt,
        lastLoginAt: t.passwordHash ? t.lastLoginAt : null,
        suspended: suspended.has(t.id),
        assignments: t.seniorsTeacherAssignments.map((a) => ({
          classId: a.classId,
          className: a.class.name,
          section: a.class.section,
          subjectId: a.subjectId,
          subjectName: a.subject.name,
        })),
      })),
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        section: c.section,
      })),
      subjects,
    });
  }

  if (section === "students") {
    const students = await prisma.seniorsStudentProfile.findMany({
      where: {
        tenantId: auth.tenantId,
        student: { tenantId: auth.tenantId, userType: "student" },
        class: { tenantId: auth.tenantId },
      },
      include: {
        student: { select: { id: true, fullName: true, email: true, phone: true, joinedAt: true, lastLoginAt: true, passwordHash: true } },
        class: true,
      },
      orderBy: { createdAt: "desc" },
    });
    const classes = await prisma.seniorsClass.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    const suspended = await listSuspendedUserIds(auth.tenantId);
    return NextResponse.json({
      students: students.map((s) => ({
        id: s.student.id,
        fullName: s.student.fullName,
        email: s.student.email,
        phone: s.student.phone,
        rollNumber: s.rollNumber,
        classId: s.classId,
        className: s.class.name,
        section: s.class.section,
        joinedAt: s.student.joinedAt,
        lastLoginAt: s.student.passwordHash ? s.student.lastLoginAt : null,
        suspended: suspended.has(s.student.id),
      })),
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        section: c.section,
        board: c.board,
      })),
    });
  }

  if (section === "parents") {
    const parents = await prisma.platformUser.findMany({
      where: { tenantId: auth.tenantId, userType: "parent" },
      include: {
        seniorsParentLinks: {
          where: { tenantId: auth.tenantId, student: { tenantId: auth.tenantId, userType: "student" } },
          include: { student: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: { fullName: "asc" },
    });
    const students = await prisma.platformUser.findMany({
      where: { tenantId: auth.tenantId, userType: "student" },
      select: { id: true, fullName: true, email: true },
      orderBy: { fullName: "asc" },
    });
    const suspended = await listSuspendedUserIds(auth.tenantId);
    return NextResponse.json({
      parents: parents.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        email: p.email,
        phone: p.phone,
        lastLoginAt: p.passwordHash ? p.lastLoginAt : null,
        suspended: suspended.has(p.id),
        children: p.seniorsParentLinks.map((l) => ({
          id: l.student.id,
          name: l.student.fullName,
        })),
      })),
      students,
    });
  }

  if (section === "classes") {
    const classes = await prisma.seniorsClass.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { students: true, subjects: true } },
        subjects: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, name: true },
        },
      },
    });
    return NextResponse.json({
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        section: c.section,
        board: c.board,
        sortOrder: c.sortOrder,
        studentCount: c._count.students,
        subjectCount: c._count.subjects,
        subjects: c.subjects,
      })),
    });
  }

  if (section === "content") {
    return NextResponse.json(await loadContentOversight(auth.tenantId));
  }

  if (section === "settings") {
    const settings = await prisma.seniorsSchoolSettings.findUnique({
      where: { tenantId: auth.tenantId },
    });
    return NextResponse.json({
      settings: settings ?? {
        schoolName: "",
        logoUrl: "",
        primaryColor: "#2563EB",
        markingScheme: "",
        answerFormat: "",
      },
    });
  }

  if (section === "enquiries") {
    const [enquiries, classes, subjects, students] = await Promise.all([
      prisma.seniorsJoinRequest.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      }),
      prisma.seniorsClass.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.seniorsSubject.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, classId: true },
      }),
      prisma.platformUser.findMany({
        where: { tenantId: auth.tenantId, userType: "student" },
        select: { id: true, fullName: true, email: true },
        orderBy: { fullName: "asc" },
      }),
    ]);
    return NextResponse.json({
      enquiries: enquiries.map((e) => ({
        id: e.id,
        role: e.role,
        fullName: e.fullName,
        email: e.email,
        phone: e.phone,
        requestedClassLabel: e.requestedClassLabel,
        rollNumber: e.rollNumber,
        requestedSubject: e.requestedSubject,
        status: e.status,
        rejectionReason: e.rejectionReason,
        reviewedAt: e.reviewedAt,
        createdAt: e.createdAt,
      })),
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        section: c.section,
      })),
      subjects,
      students,
    });
  }

  return NextResponse.json({ error: "Unknown section" }, { status: 400 });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = (await request.json()) as {
      action?:
        | "create-user"
        | "update-user"
        | "create-invite"
        | "suspend-user"
        | "reactivate-user"
        | "reset-credentials"
        | "delete-user"
        | "bulk-delete-users"
        | "bulk-add-teacher-assignment"
        | "bulk-move-students"
        | "save-settings"
        | "link-parent"
        | "unlink-parent"
        | "create-class"
        | "update-class"
        | "delete-class"
        | "bulk-delete-classes"
        | "bulk-update-classes-board"
        | "bulk-add-subject"
        | "create-subject"
        | "update-subject"
        | "delete-subject"
        | "set-teacher-assignments"
        | "promote-class"
        | "bulk-create-students"
        | "bulk-create-teachers"
        | "bulk-create-parents"
        | "approve-join-request"
        | "reject-join-request"
        | "create-exam"
        | "update-exam"
        | "delete-exam"
        | "bulk-delete-exams"
        | "bulk-update-exams-class"
        | "create-announcement"
        | "update-announcement"
        | "delete-announcement"
        | "bulk-delete-announcements"
        | "bulk-update-announcements-audience";
      requestId?: string;
      rejectionReason?: string;
      reason?: string;
      userId?: string;
      userIds?: string[];
      classId?: string;
      classIds?: string[];
      subjectId?: string;
      examId?: string;
      examIds?: string[];
      announcementId?: string;
      announcementIds?: string[];
      audienceType?: "all" | "roles" | "people";
      audienceRoles?: string[];
      targetClassIds?: string[];
      targetUserIds?: string[];
      fromClassId?: string;
      toClassId?: string;
      fullName?: string;
      email?: string;
      password?: string;
      userType?: "student" | "parent" | "teacher";
      phone?: string;
      rollNumber?: string;
      childStudentId?: string;
      childStudentIds?: string[];
      parentId?: string;
      name?: string;
      names?: string[];
      section?: string;
      board?: string;
      sortOrder?: number;
      schoolName?: string;
      logoUrl?: string;
      primaryColor?: string;
      markingScheme?: string;
      answerFormat?: string;
      title?: string;
      body?: string;
      subjectName?: string;
      examAt?: string;
      targetClassId?: string | null;
      durationMinutes?: number | null | string;
      totalMarks?: number | null | string;
      passingMarks?: number | null | string;
      instructions?: string | null;
      status?: string;
      topicIds?: string[];
      assignments?: { classId: string; subjectId: string }[];
      students?: {
        fullName: string;
        email: string;
        password?: string;
        phone?: string;
        classId: string;
        rollNumber?: string;
      }[];
      teachers?: {
        fullName: string;
        email: string;
        password?: string;
        phone?: string;
      }[];
      parents?: {
        fullName: string;
        email: string;
        password?: string;
        phone?: string;
        children?: string[];
      }[];
    };

    if (body.action === "create-announcement" || body.action === "update-announcement") {
      if (!body.title?.trim() || !body.body?.trim()) {
        return NextResponse.json(
          { error: "Title and message are required" },
          { status: 400 },
        );
      }
      if (body.action === "update-announcement" && !body.announcementId) {
        return NextResponse.json({ error: "announcementId is required" }, { status: 400 });
      }
      const input = {
        title: body.title,
        body: body.body,
        audienceType: body.audienceType,
        audienceRoles: body.audienceRoles,
        targetClassIds: body.targetClassIds,
        targetUserIds: body.targetUserIds,
      };
      const announcement =
        body.action === "create-announcement"
          ? await createAnnouncement(auth.tenantId, {
              ...input,
              createdByName: auth.session.fullName,
              source: "school" as const,
            })
          : await updateAnnouncement(auth.tenantId, body.announcementId!, input);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json(
        { ok: true, announcement },
        { status: body.action === "create-announcement" ? 201 : 200 },
      );
    }

    if (body.action === "delete-announcement") {
      if (!body.announcementId) {
        return NextResponse.json({ error: "announcementId is required" }, { status: 400 });
      }
      await deleteAnnouncement(auth.tenantId, body.announcementId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "bulk-delete-announcements") {
      if (!Array.isArray(body.announcementIds) || body.announcementIds.length === 0) {
        return NextResponse.json({ error: "announcementIds are required" }, { status: 400 });
      }
      const result = await deleteAnnouncements(auth.tenantId, body.announcementIds);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "bulk-update-announcements-audience") {
      if (!Array.isArray(body.announcementIds) || body.announcementIds.length === 0) {
        return NextResponse.json({ error: "announcementIds are required" }, { status: 400 });
      }
      const result = await updateAnnouncementsAudience(auth.tenantId, body.announcementIds, {
        source: "school",
        audienceType: body.audienceType,
        audienceRoles: body.audienceRoles,
        targetClassIds: body.targetClassIds,
        targetUserIds: body.targetUserIds,
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "create-exam" || body.action === "update-exam") {
      if (!body.title?.trim() || !body.examAt) {
        return NextResponse.json(
          { error: "Exam title and date are required" },
          { status: 400 },
        );
      }
      if (body.action === "update-exam" && !body.examId) {
        return NextResponse.json({ error: "examId is required" }, { status: 400 });
      }

      const parseNullableNumber = (val: unknown) => {
        if (val === undefined) return undefined;
        if (val === null || val === "") return null;
        const num = Number(val);
        return Number.isNaN(num) ? undefined : num;
      };

      const parseNullableString = (val: unknown) => {
        if (val === undefined) return undefined;
        if (val === null) return null;
        if (typeof val === "string") return val.trim();
        return undefined;
      };

      const input = {
        title: body.title,
        subjectName: body.subjectName,
        examAt: body.examAt,
        targetClassId: body.targetClassId,
        durationMinutes: parseNullableNumber(body.durationMinutes),
        totalMarks: parseNullableNumber(body.totalMarks),
        passingMarks: parseNullableNumber(body.passingMarks),
        instructions: parseNullableString(body.instructions),
        status: typeof body.status === "string" ? body.status : undefined,
        topicIds: Array.isArray(body.topicIds) ? body.topicIds : undefined,
      };

      try {
        const exam =
          body.action === "create-exam"
            ? await createSchoolExam(auth.tenantId, input)
            : await updateSchoolExam(auth.tenantId, body.examId!, input);
        revalidateSeniorsDashboards(auth.tenantId);
        return NextResponse.json(
          { ok: true, exam },
          { status: body.action === "create-exam" ? 201 : 200 },
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to save exam";
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (body.action === "delete-exam") {
      if (!body.examId) {
        return NextResponse.json({ error: "examId is required" }, { status: 400 });
      }
      await deleteSchoolExam(auth.tenantId, body.examId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "bulk-delete-exams") {
      if (!Array.isArray(body.examIds) || body.examIds.length === 0) {
        return NextResponse.json({ error: "examIds are required" }, { status: 400 });
      }
      const result = await deleteSchoolExams(auth.tenantId, body.examIds);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "bulk-update-exams-class") {
      if (!Array.isArray(body.examIds) || body.examIds.length === 0) {
        return NextResponse.json({ error: "examIds are required" }, { status: 400 });
      }
      const result = await updateSchoolExamsClass(
        auth.tenantId,
        body.examIds,
        body.targetClassId ?? null,
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "approve-join-request") {
      if (!body.requestId) {
        return NextResponse.json({ error: "requestId is required" }, { status: 400 });
      }
      const result = await approveSeniorsJoinRequest(
        auth.tenantId,
        body.requestId,
        auth.session.userId,
        {
          classId: body.classId,
          rollNumber: body.rollNumber,
          teacherAssignments: body.assignments,
          childStudentId: body.childStudentId,
          childStudentIds: body.childStudentIds,
        },
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({
        ok: true,
        user: {
          id: result.user.id,
          fullName: result.user.fullName,
          email: result.user.email,
          role: result.user.userType,
        },
        request: {
          id: result.request.id,
          status: result.request.status,
        },
      });
    }

    if (body.action === "reject-join-request") {
      if (!body.requestId) {
        return NextResponse.json({ error: "requestId is required" }, { status: 400 });
      }
      const request = await rejectSeniorsJoinRequest(
        auth.tenantId,
        body.requestId,
        auth.session.userId,
        body.rejectionReason ?? "",
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({
        ok: true,
        request: {
          id: request.id,
          status: request.status,
          rejectionReason: request.rejectionReason,
        },
      });
    }

    if (body.action === "save-settings") {
      // School name, logo and colours are managed by the Seniors super admin.
      const settings = await upsertSchoolSettings(auth.tenantId, {
        markingScheme: body.markingScheme,
        answerFormat: body.answerFormat,
      });
      revalidateTag(seniorsTenantShellCacheTag(slug), { expire: 0 });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, settings });
    }

    if (body.action === "create-class") {
      if (!body.name?.trim()) {
        return NextResponse.json({ error: "Class name is required" }, { status: 400 });
      }
      const klass = await createSchoolClass(auth.tenantId, {
        name: body.name,
        section: body.section,
        board: body.board,
        sortOrder: body.sortOrder,
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, class: klass }, { status: 201 });
    }

    if (body.action === "update-class") {
      if (!body.classId) {
        return NextResponse.json({ error: "classId is required" }, { status: 400 });
      }
      const klass = await updateSchoolClass(auth.tenantId, body.classId, {
        name: body.name,
        section: body.section,
        board: body.board,
        sortOrder: body.sortOrder,
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, class: klass });
    }

    if (body.action === "delete-class") {
      if (!body.classId) {
        return NextResponse.json({ error: "classId is required" }, { status: 400 });
      }
      await deleteSchoolClass(auth.tenantId, body.classId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "bulk-delete-classes") {
      if (!Array.isArray(body.classIds) || body.classIds.length === 0) {
        return NextResponse.json({ error: "classIds are required" }, { status: 400 });
      }
      const result = await deleteSchoolClasses(auth.tenantId, body.classIds);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "bulk-update-classes-board") {
      if (!Array.isArray(body.classIds) || body.classIds.length === 0) {
        return NextResponse.json({ error: "classIds are required" }, { status: 400 });
      }
      const result = await updateSchoolClassesBoard(
        auth.tenantId,
        body.classIds,
        body.board ?? "CBSE",
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "bulk-add-subject") {
      const names = (
        Array.isArray(body.names) && body.names.length > 0
          ? body.names
          : body.name?.trim()
            ? [body.name]
            : []
      )
        .map((n) => n.trim())
        .filter(Boolean);
      if (!Array.isArray(body.classIds) || body.classIds.length === 0 || names.length === 0) {
        return NextResponse.json(
          { error: "classIds and at least one subject name are required" },
          { status: 400 },
        );
      }
      const created: { classId: string; id: string; name: string }[] = [];
      const skipped: { classId: string; reason: string }[] = [];
      for (const classId of body.classIds) {
        for (const name of names) {
          try {
            const subject = await createSchoolSubject(auth.tenantId, {
              classId,
              name,
              sortOrder: body.sortOrder,
            });
            created.push({ classId, id: subject.id, name: subject.name });
          } catch (error) {
            skipped.push({
              classId,
              reason: error instanceof Error ? error.message : "Failed",
            });
          }
        }
      }
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, created, skipped });
    }

    if (body.action === "create-subject") {
      if (!body.classId || !body.name?.trim()) {
        return NextResponse.json(
          { error: "classId and subject name are required" },
          { status: 400 },
        );
      }
      const subject = await createSchoolSubject(auth.tenantId, {
        classId: body.classId,
        name: body.name,
        sortOrder: body.sortOrder,
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, subject }, { status: 201 });
    }

    if (body.action === "update-subject") {
      if (!body.subjectId) {
        return NextResponse.json({ error: "subjectId is required" }, { status: 400 });
      }
      const subject = await updateSchoolSubject(auth.tenantId, body.subjectId, {
        name: body.name,
        sortOrder: body.sortOrder,
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, subject });
    }

    if (body.action === "delete-subject") {
      if (!body.subjectId) {
        return NextResponse.json({ error: "subjectId is required" }, { status: 400 });
      }
      await deleteSchoolSubject(auth.tenantId, body.subjectId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "set-teacher-assignments") {
      if (!body.userId) {
        return NextResponse.json({ error: "userId is required" }, { status: 400 });
      }
      const assignments = await setTeacherAssignments(
        auth.tenantId,
        body.userId,
        body.assignments ?? [],
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({
        ok: true,
        assignments: assignments.map((a) => ({
          classId: a.classId,
          className: a.class.name,
          section: a.class.section,
          subjectId: a.subjectId,
          subjectName: a.subject.name,
        })),
      });
    }

    if (body.action === "promote-class") {
      if (!body.fromClassId || !body.toClassId) {
        return NextResponse.json(
          { error: "fromClassId and toClassId are required" },
          { status: 400 },
        );
      }
      const result = await promoteClassStudents(
        auth.tenantId,
        body.fromClassId,
        body.toClassId,
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "bulk-create-students") {
      if (!Array.isArray(body.students) || body.students.length === 0) {
        return NextResponse.json({ error: "students array is required" }, { status: 400 });
      }
      const results = await bulkCreateStudents(auth.tenantId, body.students);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({
        ok: true,
        results,
        created: results.filter((r) => r.ok).length,
        failed: results.filter((r) => !r.ok).length,
      });
    }

    if (body.action === "bulk-create-teachers") {
      if (!Array.isArray(body.teachers) || body.teachers.length === 0) {
        return NextResponse.json({ error: "teachers array is required" }, { status: 400 });
      }
      const assignment =
        body.classId && body.subjectId
          ? { classId: body.classId, subjectId: body.subjectId }
          : undefined;
      const results = await bulkCreateTeachers(auth.tenantId, body.teachers, assignment);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({
        ok: true,
        results,
        created: results.filter((r) => r.ok).length,
        failed: results.filter((r) => !r.ok).length,
      });
    }

    if (body.action === "bulk-create-parents") {
      if (!Array.isArray(body.parents) || body.parents.length === 0) {
        return NextResponse.json({ error: "parents array is required" }, { status: 400 });
      }
      const results = await bulkCreateParents(auth.tenantId, body.parents);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({
        ok: true,
        results,
        created: results.filter((r) => r.ok).length,
        failed: results.filter((r) => !r.ok).length,
      });
    }

    if (body.action === "link-parent") {
      if (!body.parentId || !body.childStudentId) {
        return NextResponse.json(
          { error: "parentId and childStudentId are required" },
          { status: 400 },
        );
      }
      // H-1: Cross-tenant IDOR guard — verify both users belong to this tenant
      const prisma = getPrismaClient();
      const [parentUser, studentUser] = await Promise.all([
        prisma.platformUser.findFirst({
          where: { id: body.parentId, tenantId: auth.tenantId, userType: "parent" },
          select: { id: true },
        }),
        prisma.platformUser.findFirst({
          where: { id: body.childStudentId, tenantId: auth.tenantId, userType: "student" },
          select: { id: true },
        }),
      ]);
      if (!parentUser || !studentUser) {
        return NextResponse.json(
          { error: "Invalid parentId or childStudentId for this school" },
          { status: 400 },
        );
      }
      const link = await prisma.seniorsParentChild.upsert({
        where: {
          parentId_studentId: {
            parentId: body.parentId,
            studentId: body.childStudentId,
          },
        },
        create: {
          tenantId: auth.tenantId,
          parentId: body.parentId,
          studentId: body.childStudentId,
        },
        update: {},
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, link });
    }

    if (body.action === "unlink-parent") {
      if (!body.parentId || !body.childStudentId) {
        return NextResponse.json(
          { error: "parentId and childStudentId are required" },
          { status: 400 },
        );
      }
      await unlinkParentChild(auth.tenantId, body.parentId, body.childStudentId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (
      body.action === "create-invite" ||
      body.action === "suspend-user" ||
      body.action === "reactivate-user" ||
      body.action === "reset-credentials"
    ) {
      const userId = typeof body.userId === "string" ? body.userId.trim() : "";
      if (!userId) return NextResponse.json({ error: "userId is required" }, { status: 400 });
      if (userId === auth.session.userId) {
        return NextResponse.json({ error: "You cannot manage your own access here" }, { status: 403 });
      }
      if (body.action === "suspend-user") {
        await suspendSchoolUser(auth.tenantId, userId, {
          id: auth.session.userId,
          name: auth.session.fullName,
        }, typeof body.reason === "string" ? body.reason.trim() : "");
        revalidateSeniorsDashboards(auth.tenantId);
        return NextResponse.json({ ok: true, suspended: true });
      }
      if (body.action === "reactivate-user") {
        await reactivateSchoolUser(auth.tenantId, userId);
        revalidateSeniorsDashboards(auth.tenantId);
        return NextResponse.json({ ok: true, suspended: false });
      }
      const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin;
      const invite = body.action === "reset-credentials"
        ? await resetSchoolUserCredentials(auth.tenantId, userId, origin)
        : await createSeniorsActivationLink(auth.tenantId, userId, origin);
      if (body.action === "reset-credentials") revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, invite }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "update-user") {
      if (!body.userId) {
        return NextResponse.json({ error: "userId is required" }, { status: 400 });
      }
      const user = await updateSchoolUser(auth.tenantId, body.userId, {
        fullName: body.fullName,
        email: body.email,
        password: body.password,
        phone: body.phone,
        classId: body.classId,
        rollNumber: body.rollNumber,
        teacherAssignments: body.assignments,
        childStudentIds: Array.isArray(body.childStudentIds) ? body.childStudentIds : undefined,
      });

      const prisma = getPrismaClient();
      if (user.userType === "student") {
        const profile = await prisma.seniorsStudentProfile.findUnique({
          where: { studentId: user.id },
          include: { class: true },
        });
        revalidateSeniorsDashboards(auth.tenantId);
        return NextResponse.json({
          ok: true,
          user: {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            rollNumber: profile?.rollNumber ?? "",
            classId: profile?.classId ?? "",
            className: profile?.class.name ?? "",
            sectionName: profile?.class.section ?? "",
          },
        });
      }

      if (user.userType === "teacher") {
        const assignments = await prisma.seniorsTeacherAssignment.findMany({
          where: { tenantId: auth.tenantId, teacherId: user.id },
          include: {
            class: { select: { name: true, section: true } },
            subject: { select: { name: true } },
          },
        });
        revalidateSeniorsDashboards(auth.tenantId);
        return NextResponse.json({
          ok: true,
          user: {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            assignments: assignments.map((a) => ({
              classId: a.classId,
              className: a.class.name,
              section: a.class.section,
              subjectId: a.subjectId,
              subjectName: a.subject.name,
            })),
          },
        });
      }

      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({
        ok: true,
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
        },
      });
    }

    if (body.action === "delete-user") {
      if (!body.userId) {
        return NextResponse.json({ error: "userId is required" }, { status: 400 });
      }
      await deleteSchoolUser(auth.tenantId, body.userId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "bulk-delete-users") {
      if (!Array.isArray(body.userIds) || body.userIds.length === 0) {
        return NextResponse.json({ error: "userIds are required" }, { status: 400 });
      }
      const result = await deleteSchoolUsers(
        auth.tenantId,
        body.userIds,
        body.userType === "teacher" || body.userType === "student" || body.userType === "parent"
          ? body.userType
          : undefined,
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "bulk-move-students") {
      if (!Array.isArray(body.userIds) || body.userIds.length === 0 || !body.classId) {
        return NextResponse.json(
          { error: "userIds and classId are required" },
          { status: 400 },
        );
      }
      const result = await moveStudentsToClass(auth.tenantId, body.userIds, body.classId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "bulk-add-teacher-assignment") {
      if (
        !Array.isArray(body.userIds) ||
        body.userIds.length === 0 ||
        !body.classId ||
        !body.subjectId
      ) {
        return NextResponse.json(
          { error: "userIds, classId and subjectId are required" },
          { status: 400 },
        );
      }
      const result = await addAssignmentToTeachers(auth.tenantId, body.userIds, {
        classId: body.classId,
        subjectId: body.subjectId,
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (
      !body.fullName?.trim() ||
      !body.email?.trim() ||
      !body.password?.trim() ||
      !body.userType
    ) {
      return NextResponse.json(
        { error: "fullName, email, password and userType are required" },
        { status: 400 },
      );
    }

    // C-3: Prevent privilege escalation — only allow non-admin user types
    const ALLOWED_USER_TYPES = ["student", "teacher", "parent"] as const;
    if (!(ALLOWED_USER_TYPES as readonly string[]).includes(body.userType)) {
      return NextResponse.json(
        { error: "Invalid userType" },
        { status: 400 },
      );
    }

    const user = await createSchoolUser(auth.tenantId, {
      fullName: body.fullName,
      email: body.email,
      password: body.password,
      userType: body.userType,
      phone: body.phone,
      classId: body.classId,
      rollNumber: body.rollNumber,
      childStudentId: body.childStudentId,
      childStudentIds: body.childStudentIds,
      teacherAssignments: body.assignments,
    });

    let assignments: {
      classId: string;
      className: string;
      section: string;
      subjectId: string;
      subjectName: string;
    }[] = [];
    if (body.userType === "teacher" && body.assignments?.length) {
      const saved = await getPrismaClient().seniorsTeacherAssignment.findMany({
        where: { tenantId: auth.tenantId, teacherId: user.id },
        include: { class: true, subject: true },
        orderBy: { createdAt: "asc" },
      });
      assignments = saved.map((a) => ({
        classId: a.classId,
        className: a.class.name,
        section: a.class.section,
        subjectId: a.subjectId,
        subjectName: a.subject.name,
      }));
    }

    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json(
      {
        ok: true,
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          userType: user.userType,
          assignments,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ManageableSchoolUserNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof FeatureNotSetUpError || error instanceof SessionRevocationStoreError) {
      return NextResponse.json({ error: "Account access changes are temporarily unavailable" }, { status: 503 });
    }
    if (error instanceof InvalidStudentClassError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "User not found in this school") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message.startsWith("This account is already active.")) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    if (["Email already exists", "User not found", "Teacher not found", "Parent not found",
      "Class not found in this school", "Subject does not belong to the selected class",
      "Select students from this school."].includes(message)) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to save school changes" }, { status: 500 });
  }
}
