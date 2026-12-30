/**
 * Weekly teacher insight, based on activity counts for currently assigned
 * class/subject pairs. Private student-authored questions never enter this
 * query, its response, or an external AI prompt.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { completeSeniorsChat, getSeniorsLlmConfig } from "@/infrastructure/ai/seniors-llm";
import { teacherTopicWhere } from "@/infrastructure/seniors/teacher-subject-scope";
import {
  parseAiDoubtInsights,
  type AiDoubtInsights,
  type DeterministicDoubtSummary,
} from "@/shared/lib/doubt-summary";

export const DOUBT_SUMMARY_DAYS = 7;
const MAX_QUESTIONS = 500;
const MIN_PROVIDER_STUDENTS = 3;

export type TeacherDoubtSummary = DeterministicDoubtSummary & {
  classes: { id: string; label: string }[];
  classId: string | null;
  from: string;
  to: string;
  truncated: boolean;
  ai: (AiDoubtInsights & { provider: string }) | null;
  aiStatus: "used" | "offline" | "failed" | "skipped";
};

async function loadAssignedActivity(tenantId: string, teacherId: string, requestedClassId?: string) {
  const prisma = getPrismaClient();
  const to = new Date();
  const from = new Date(to.getTime() - DOUBT_SUMMARY_DAYS * 24 * 3600 * 1000);

  // A bounded, read-only snapshot joins current assignment pairs to the
  // current roster. No cached response can outlive a revoked assignment.
  const result = await prisma.$transaction(async (tx) => {
    const assignments = (await tx.seniorsTeacherAssignment.findMany({
      where: { tenantId, teacherId, class: { tenantId }, subject: { tenantId, class: { tenantId } } },
      select: {
        classId: true, subjectId: true,
        class: { select: { id: true, name: true, section: true, sortOrder: true } },
        subject: { select: { classId: true, name: true } },
      },
    })).filter((a) => a.classId === a.subject.classId);
    const classMap = new Map(assignments.map((a) => [a.classId, {
      id: a.classId,
      label: [a.class.name, a.class.section].filter(Boolean).join(" "),
      sort: a.class.sortOrder,
    }]));
    const classes = [...classMap.values()]
      .sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label))
      .map(({ id, label }) => ({ id, label }));
    const requested = requestedClassId?.trim();
    const classId = requested && classMap.has(requested) ? requested : null;
    // An explicitly unauthorized class selection must not broaden to all classes.
    const classIds = requested ? (classId ? [classId] : []) : classes.map((c) => c.id);
    const profiles = classIds.length ? await tx.seniorsStudentProfile.findMany({
      where: { tenantId, classId: { in: classIds }, class: { tenantId }, student: { tenantId, userType: "student" } },
      select: { studentId: true, classId: true },
    }) : [];
    const filters = classIds.flatMap((id) => {
      const studentIds = profiles.filter((p) => p.classId === id).map((p) => p.studentId);
      const pairs = assignments.filter((a) => a.classId === id).map((a) => ({
        classId: a.classId, subjectId: a.subjectId, subjectName: a.subject.name,
      }));
      return studentIds.length && pairs.length ? [{
        thread: { tenantId, studentId: { in: studentIds }, topic: teacherTopicWhere(tenantId, pairs) },
      }] : [];
    });
    const messages = filters.length ? await tx.seniorsAiMessage.findMany({
      where: { role: "user", createdAt: { gte: from, lte: to }, OR: filters },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MAX_QUESTIONS + 1,
      // Never select content, thread titles or student names/contact details.
      // Internal student IDs only support distinct counting.
      select: { thread: { select: {
        studentId: true,
        topic: { select: { title: true, chapter: { select: { subject: { select: { name: true } } } } } },
      } } },
    }) : [];
    return { classes, classId, messages };
  }, { isolationLevel: "RepeatableRead" });

  const truncated = result.messages.length > MAX_QUESTIONS;
  const groups = new Map<string,{topicTitle:string;subjectName:string;questions:number;students:Set<string>}>();
  const distinct = new Set<string>();
  let totalQuestions = 0;
  for (const m of result.messages.slice(0, MAX_QUESTIONS)) {
    const topic = m.thread.topic;
    if (!topic) continue;
    const topicTitle = topic.title;
    const subjectName = topic.chapter.subject.name;
    const key = JSON.stringify([subjectName,topicTitle]);
    const group = groups.get(key) ?? { topicTitle, subjectName, questions: 0, students: new Set<string>() };
    group.questions++;
    group.students.add(m.thread.studentId);
    groups.set(key,group);
    distinct.add(m.thread.studentId);
    totalQuestions++;
  }
  const topics = [...groups.values()].map((g) => ({
    topicTitle: g.topicTitle, subjectName: g.subjectName, questions: g.questions, students: g.students.size,
    // Retain the response shape for existing clients without exposing raw questions or tokens.
    keywords: [], sampleQuestions: [],
  })).sort((a,b)=>b.questions-a.questions || b.students-a.students || a.subjectName.localeCompare(b.subjectName) || a.topicTitle.localeCompare(b.topicTitle));
  return {
    classes: result.classes, classId: result.classId, from: from.toISOString(), to: to.toISOString(), truncated,
    totalQuestions, totalStudents: distinct.size, topics, keywords: [],
    confusions: topics.filter((t)=>t.questions>=2).slice(0,8).map((t)=>({
      topicTitle:t.topicTitle, confusion:"Repeated questions about this topic", count:t.questions,
      suggestion:"Check understanding in class with a short worked example.",
    })),
  };
}

export async function loadTeacherDoubtSummary(
  tenantId: string,
  teacherId: string,
  options: { classId?: string; useAi?: boolean } = {},
): Promise<TeacherDoubtSummary> {
  const base = await loadAssignedActivity(tenantId, teacherId, options.classId);
  const skipped: TeacherDoubtSummary = { ...base, ai: null, aiStatus: "skipped" };
  // Independent opt-in is required in addition to the normal provider release gate.
  // Only aggregate counts for cohorts of at least three students can leave Seniors.
  if (options.useAi === false || process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI !== "true") return skipped;
  const eligible = base.topics.filter((t) => t.students >= MIN_PROVIDER_STUDENTS).slice(0, 12);
  if (!eligible.length) return skipped;
  const config = getSeniorsLlmConfig();
  if (!config) return { ...skipped, aiStatus: "offline" };
  let ai: TeacherDoubtSummary["ai"] = null;
  let aiStatus: TeacherDoubtSummary["aiStatus"] = "failed";
  try {
    // Symbolic topic aliases only: no curriculum names, tenant IDs, student IDs or text.
    const counts = eligible.map((t,i)=>({ topic: `T${i+1}`, questions: t.questions, students: t.students }));
    const raw = await completeSeniorsChat([
      { role: "system", content: "You receive anonymous counts of academic questions for symbolic topics. Provide general revision-planning suggestions only. These counts do not reveal specific misconceptions. Do not infer individual traits or make content-specific claims. Output JSON: {\"overview\":string,\"confusions\":[{\"topicTitle\":\"T1\",\"confusion\":string,\"suggestion\":string}]}. Use only supplied aliases." },
      { role: "user", content: JSON.stringify(counts) },
    ]);
    const parsed = parseAiDoubtInsights(raw);
    if (parsed) {
      const labels = new Map(eligible.map((t,i)=>[`T${i+1}`,t.topicTitle]));
      ai = { provider: config.provider, overview: parsed.overview.slice(0,600), confusions: parsed.confusions.flatMap((c)=>{
        const title = labels.get(c.topicTitle);
        return title ? [{topicTitle:title,confusion:c.confusion.slice(0,200),suggestion:c.suggestion.slice(0,300)}] : [];
      }) };
      aiStatus = "used";
    }
  } catch {
    // The local aggregate remains available even when the provider fails.
  }

  // A provider may take seconds. Re-read scope/roster/activity rather than
  // returning an earlier snapshot after a teacher or student changes classes.
  const latest = await loadAssignedActivity(tenantId, teacherId, options.classId);
  const fingerprint = (v: typeof base) => JSON.stringify([v.classes,v.classId,v.totalQuestions,v.totalStudents,v.topics,v.truncated]);
  if (fingerprint(base) !== fingerprint(latest)) return { ...latest, ai:null, aiStatus:"skipped" };
  return { ...latest, ai, aiStatus };
}
