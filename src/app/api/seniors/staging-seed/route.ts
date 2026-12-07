import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/infrastructure/auth/password";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";
import { deleteSchool } from "@/infrastructure/seniors/seniors-platform-mutations";
import { isValidSchoolSlug } from "@/shared/lib/seniors-platform-urls";

const STAGING_PREFIX = "staging-rehearsal-";
const STAGING_HOST = "aws-0-ap-south-1.pooler.supabase.com";
const STAGING_USER = "postgres.fsolifpblkasylzbdols";

function isAllowedDatabase(value: string | undefined, preview: boolean): boolean {
  try {
    const url = new URL(value ?? "");
    if (!["postgres:", "postgresql:"].includes(url.protocol)) return false;
    if ([...url.searchParams.keys()].some((key) => key !== "sslmode")) return false;
    if (preview) {
      return url.hostname === STAGING_HOST && url.port === "5432" &&
        url.username === STAGING_USER && url.pathname === "/postgres";
    }
    return ["localhost", "127.0.0.1"].includes(url.hostname);
  } catch {
    return false;
  }
}

function assertStagingOnlyAllowed(request: Request): NextResponse | null {
  const preview = process.env.VERCEL_ENV === "preview";
  const local = !process.env.VERCEL_ENV && process.env.SENIORS_ISOLATED_TEST_DB === "1";
  const expected = process.env.SENIORS_STAGING_REHEARSAL_TOKEN?.trim() ?? "";
  const supplied = request.headers.get("x-seniors-rehearsal-token") ?? "";
  if ((!preview && !local) || !/^[a-f0-9]{64}$/.test(expected) ||
      !/^[a-f0-9]{64}$/.test(supplied) ||
      !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!isDatabaseConfigured() ||
      !isAllowedDatabase(process.env.DATABASE_URL, preview) ||
      (preview && !isAllowedDatabase(process.env.DIRECT_URL, true))) {
    return NextResponse.json({ error: "Rehearsal database unavailable" }, { status: 503 });
  }
  return null;
}

async function assertNotProductionDatabase(): Promise<NextResponse | null> {
  const prisma = getPrismaClient();
  const nonStagingTenants = await prisma.tenant.count({
    where: {
      NOT: { slug: { startsWith: STAGING_PREFIX } },
    },
  });
  if (nonStagingTenants > 0) {
    return NextResponse.json(
      {
        error:
          "Refusing to seed: database contains non-staging tenants (production database safeguard).",
      },
      { status: 403 },
    );
  }
  return null;
}

export async function POST(request: Request) {
  const denied = assertStagingOnlyAllowed(request);
  if (denied) return denied;

  const ip = clientIpFromRequest(request);
  const limited = await enforceDistributedRateLimit(
    [
      {
        key: `staging-seed:ip:${ip}`,
        maxRequests: 15,
        windowMs: 60 * 60 * 1000,
      },
    ],
    "Too many staging seed requests. Try again later.",
  );
  if (limited) return limited;

  try {
    const prodGuard = await assertNotProductionDatabase();
    if (prodGuard) return prodGuard;

    const stamp = Date.now().toString(36);
    const suffix = randomBytes(3).toString("hex");
    const tenantSlug = `${STAGING_PREFIX}${stamp}-${suffix}`.slice(0, 40);
    if (!isValidSchoolSlug(tenantSlug)) {
      return NextResponse.json({ error: "Invalid generated slug" }, { status: 400 });
    }

    const teacherEmail = `teacher-${suffix}@${tenantSlug}.example.test`;
    const studentEmail = `student-${suffix}@${tenantSlug}.example.test`;
    const teacherPassword = randomBytes(12).toString("base64url");
    const studentPassword = randomBytes(12).toString("base64url");
    const adminEmail = "admin-" + suffix + "@" + tenantSlug + ".example.test";
    const unassignedEmail = "unassigned-" + suffix + "@" + tenantSlug + ".example.test";
    const adminPassword = randomBytes(12).toString("base64url");
    const unassignedPassword = randomBytes(12).toString("base64url");
    const [teacherHash, studentHash, adminHash, unassignedHash] = await Promise.all([
      hashPassword(teacherPassword),
      hashPassword(studentPassword),
      hashPassword(adminPassword),
      hashPassword(unassignedPassword),
    ]);

    const prisma = getPrismaClient();
    const seeded = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          slug: tenantSlug,
          platformName: `Staging Rehearsal ${stamp.slice(-4).toUpperCase()}`,
          ownerName: "Staging Teacher",
          activeTemplateId: "seniors-platform",
          initialized: true,
          isPublished: true,
          status: "active",
        },
      });

      await tx.seniorsSchoolSettings.create({
        data: {
          tenantId: tenant.id,
          schoolName: tenant.platformName,
        },
      });

      const year = new Date().getFullYear();
      const academicYear = await tx.seniorsAcademicYear.create({
        data: {
          tenantId: tenant.id,
          label: `${year}-${String(year + 1).slice(-2)}`,
          isActive: true,
        },
      });

      const klass = await tx.seniorsClass.create({
        data: {
          tenantId: tenant.id,
          name: "Class 10",
          section: "A",
          board: "CBSE",
          sortOrder: 1,
        },
      });

      const subject = await tx.seniorsSubject.create({
        data: {
          tenantId: tenant.id,
          classId: klass.id,
          name: "Science",
          sortOrder: 1,
        },
      });

      const chapter = await tx.seniorsChapter.create({
        data: {
          tenantId: tenant.id,
          subjectId: subject.id,
          number: 6,
          name: "Life Processes",
          sortOrder: 1,
        },
      });

      const topicSlug = `6-2-photosynthesis-${suffix}`;
      const topic = await tx.seniorsTopic.create({
        data: {
          tenantId: tenant.id,
          academicYearId: academicYear.id,
          chapterId: chapter.id,
          slug: topicSlug,
          number: "6.2",
          title: "Photosynthesis in Higher Plants",
          sortOrder: 1,
          contentStatus: "missing",
          draftLearningObjective: "Explain light and dark reactions of photosynthesis.",
          draftTeacherExplanation: "Initial draft awaiting teacher publish.",
          draftContentStatus: "in_progress",
        },
      });

      const teacher = await tx.platformUser.create({
        data: {
          id: `tch_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
          tenantId: tenant.id,
          fullName: "Priya Sharma",
          email: teacherEmail,
          passwordHash: teacherHash,
          userType: "teacher",
          source: "admin",
          emailVerified: true,
          joinedAt: new Date(),
        },
      });

      await tx.seniorsTeacherAssignment.create({
        data: {
          tenantId: tenant.id,
          teacherId: teacher.id,
          classId: klass.id,
          subjectId: subject.id,
        },
      });

      const student = await tx.platformUser.create({
        data: {
          id: `stu_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
          tenantId: tenant.id,
          fullName: "Aarav Verma",
          email: studentEmail,
          passwordHash: studentHash,
          userType: "student",
          source: "admin",
          emailVerified: true,
          joinedAt: new Date(),
        },
      });

      for (const fixture of [
        { email: adminEmail, passwordHash: adminHash, userType: "school-admin", fullName: "Rehearsal Administrator" },
        { email: unassignedEmail, passwordHash: unassignedHash, userType: "teacher", fullName: "Rehearsal Unassigned Teacher" },
      ]) {
        await tx.platformUser.create({ data: {
          ...fixture, id: "fixture_" + randomUUID(), tenantId: tenant.id,
          source: "admin", emailVerified: true, joinedAt: new Date(),
        } });
      }

      await tx.seniorsStudentProfile.create({
        data: {
          tenantId: tenant.id,
          classId: klass.id,
          studentId: student.id,
          rollNumber: "1",
        },
      });

      return {
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        classId: klass.id,
        subjectId: subject.id,
        topicId: topic.id,
        topicSlug: topic.slug,
        teacherId: teacher.id,
        studentId: student.id,
      };
    });

    return NextResponse.json({
      ok: true,
      ...seeded,
      admin: { email: adminEmail, password: adminPassword },
      unassignedTeacher: { email: unassignedEmail, password: unassignedPassword },
      teacher: {
        id: seeded.teacherId,
        email: teacherEmail,
        password: teacherPassword,
      },
      student: {
        id: seeded.studentId,
        email: studentEmail,
        password: studentPassword,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[seniors/staging-seed POST]", error);
    return NextResponse.json({ error: "Staging seed failed" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const denied = assertStagingOnlyAllowed(request);
  if (denied) return denied;
  const limited = await enforceDistributedRateLimit([{
    key: "staging-cleanup:ip:" + clientIpFromRequest(request), maxRequests: 30, windowMs: 60 * 60 * 1000,
  }], "Too many staging cleanup requests. Try again later.");
  if (limited) return limited;

  const url = new URL(request.url);
  const slug = url.searchParams.get("slug")?.trim().toLowerCase() ?? "";
  if (!slug.startsWith(STAGING_PREFIX)) {
    return NextResponse.json(
      { error: "Only staging-rehearsal-* tenants can be deleted here." },
      { status: 400 },
    );
  }

  try {
    const prodGuard = await assertNotProductionDatabase();
    if (prodGuard) return prodGuard;

    const prisma = getPrismaClient();
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, slug: true },
    });
    if (!tenant) {
      return NextResponse.json({ error: "Staging school not found" }, { status: 404 });
    }
    await deleteSchool(tenant.id, tenant.slug);
    return NextResponse.json({ ok: true, deletedSlug: tenant.slug }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[seniors/staging-seed DELETE]", error);
    return NextResponse.json({ error: "Staging cleanup failed" }, { status: 500 });
  }
}
