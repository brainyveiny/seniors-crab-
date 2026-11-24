import http from "node:http";

const BASE_URL = "http://127.0.0.1:3000";
const TENANT = "riverside-demo";

const results = [];
let passed = 0;
let failed = 0;

function report(ok, name, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}${detail ? ` (${detail})` : ""}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}${detail ? ` (${detail})` : ""}`);
  }
  results.push({ ok, name, detail });
}

class SessionJar {
  constructor() {
    this.cookies = new Map();
  }
  store(res) {
    const raw = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const c of raw) {
      const [pair] = c.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) {
        this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
    }
  }
  header() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function request(jar, path, { method = "GET", body } = {}) {
  const headers = {};
  const cookie = jar.header();
  if (cookie) headers["cookie"] = cookie;
  if (body) headers["content-type"] = "application/json";

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  jar.store(res);
  let json = null;
  const text = await res.text();
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, headers: res.headers, text, json };
}

async function auditPublicPages() {
  console.log("\n--- Auditing Public Landing & Role Login Pages ---");
  const jar = new SessionJar();
  const pages = [
    ["School Site Home", `/riverside-demo`],
    ["Role Selection Login Page", `/riverside-demo/login`],
    ["Student Login Page", `/riverside-demo/login/student`],
    ["Teacher Login Page", `/riverside-demo/login/teacher`],
    ["School Admin Login Page", `/riverside-demo/login/school`],
    ["Parent Login Page", `/riverside-demo/login/parent`],
    ["Super Admin Login Page", `/seniors/th-admin/login`],
  ];

  for (const [name, path] of pages) {
    const res = await request(jar, path);
    report(res.status === 200, name, `status: ${res.status}`);
  }
}

async function auditStudent() {
  console.log("\n--- Auditing Student Role (student1@riverside-demo.edu) ---");
  const jar = new SessionJar();
  const loginRes = await request(jar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "student1@riverside-demo.edu",
      password: "demo1234",
      role: "student",
    },
  });
  report(loginRes.status === 200 && loginRes.json?.ok, "Student Login", `user: ${loginRes.json?.user?.fullName}`);

  // Pages
  const pages = [
    ["Home Page", `/riverside-demo/student/home`],
    ["Learn Page", `/riverside-demo/student/learn`],
    ["Classes Page", `/riverside-demo/student/classes`],
    ["Exam Prep Page", `/riverside-demo/student/exam-prep`],
    ["Previous Papers Page", `/riverside-demo/student/papers`],
    ["Homework Page", `/riverside-demo/student/homework`],
    ["Leaderboard Page", `/riverside-demo/student/leaderboard`],
    ["Ask a Doubt (AI)", `/riverside-demo/student/ai-doubts`],
    ["Timetable Page", `/riverside-demo/student/timetable`],
    ["School Announcements", `/riverside-demo/student/school`],
    ["Progress Analytics", `/riverside-demo/student/progress`],
  ];

  for (const [name, path] of pages) {
    const res = await request(jar, path);
    report(res.status === 200, `Student ${name}`, `status: ${res.status}`);
  }

  // Backing APIs
  const apis = [
    ["Home API", `/api/tenants/riverside-demo/seniors/student/page?view=home`],
    ["Learn API", `/api/tenants/riverside-demo/seniors/student/page?view=learn`],
    ["Exam Prep API", `/api/tenants/riverside-demo/seniors/student/page?view=exam-prep`],
    ["Papers API", `/api/tenants/riverside-demo/seniors/student/papers`],
    ["Timetable API", `/api/tenants/riverside-demo/seniors/student/page?view=timetable`],
  ];

  let examId = null;
  for (const [name, path] of apis) {
    const res = await request(jar, path);
    report(res.status === 200 && res.json?.ok, `Student ${name}`, `status: ${res.status}`);
    if (name === "Exam Prep API" && res.json?.data?.exams?.length > 0) {
      examId = res.json.data.exams[0].id;
    }
  }

  if (examId) {
    const briefRes = await request(jar, `/riverside-demo/student/exam-prep/${examId}`);
    report(briefRes.status === 200, "Student Dedicated Exam Brief Route", `id: ${examId}`);
  }
}

async function auditTeacher() {
  console.log("\n--- Auditing Teacher Role (sharma@riverside-demo.edu) ---");
  const jar = new SessionJar();
  const loginRes = await request(jar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "sharma@riverside-demo.edu",
      password: "demo1234",
      role: "teacher",
    },
  });
  report(loginRes.status === 200 && loginRes.json?.ok, "Teacher Login", `user: ${loginRes.json?.user?.fullName}`);

  const pages = [
    ["Dashboard Page", `/riverside-demo/teacher/dashboard`],
    ["Assignments Page", `/riverside-demo/teacher/assignments`],
    ["Attendance Page", `/riverside-demo/teacher/attendance`],
    ["Classwork Page", `/riverside-demo/teacher/classwork`],
    ["Content Studio", `/riverside-demo/teacher/content`],
    ["Quizzes Page", `/riverside-demo/teacher/quizzes`],
    ["Students Roster", `/riverside-demo/teacher/students`],
    ["Announcements Page", `/riverside-demo/teacher/announcements`],
  ];

  for (const [name, path] of pages) {
    const res = await request(jar, path);
    report(res.status === 200, `Teacher ${name}`, `status: ${res.status}`);
  }
}

async function auditSchoolAdmin() {
  console.log("\n--- Auditing School Admin Role (admin@riverside-demo.edu) ---");
  const jar = new SessionJar();
  const loginRes = await request(jar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "admin@riverside-demo.edu",
      password: "demo1234",
      role: "school-admin",
    },
  });
  report(loginRes.status === 200 && loginRes.json?.ok, "School Admin Login", `user: ${loginRes.json?.user?.fullName}`);

  const pages = [
    ["Dashboard Page", `/riverside-demo/school-admin/dashboard`],
    ["Classwork Section", `/riverside-demo/school-admin/classwork`],
    ["Timetable Section", `/riverside-demo/school-admin/timetable`],
    ["Parent Services Section", `/riverside-demo/school-admin/parent-services`],
  ];

  for (const [name, path] of pages) {
    const res = await request(jar, path);
    report(res.status === 200, `School Admin ${name}`, `status: ${res.status}`);
  }
}

async function auditParent() {
  console.log("\n--- Auditing Parent Role (parent1@riverside-demo.edu) ---");
  const jar = new SessionJar();
  const loginRes = await request(jar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "parent1@riverside-demo.edu",
      password: "demo1234",
      role: "parent",
    },
  });
  report(loginRes.status === 200 && loginRes.json?.ok, "Parent Login", `user: ${loginRes.json?.user?.fullName}`);

  const pages = [
    ["Dashboard Page", `/riverside-demo/parent/dashboard`],
    ["Children Page", `/riverside-demo/parent/children`],
    ["Attendance Page", `/riverside-demo/parent/attendance`],
    ["Homework Page", `/riverside-demo/parent/homework`],
    ["Fee Records Page", `/riverside-demo/parent/fees`],
    ["Timetable Page", `/riverside-demo/parent/timetable`],
    ["Transport Page", `/riverside-demo/parent/transport`],
    ["Leave Requests Page", `/riverside-demo/parent/leave`],
    ["Test Results Page", `/riverside-demo/parent/test-results`],
  ];

  for (const [name, path] of pages) {
    const res = await request(jar, path);
    report(res.status === 200, `Parent ${name}`, `status: ${res.status}`);
  }
}

async function main() {
  console.log("=================================================");
  console.log("Seniors Full Multi-Role End-to-End Application Audit");
  console.log("=================================================");

  await auditPublicPages();
  await auditStudent();
  await auditTeacher();
  await auditSchoolAdmin();
  await auditParent();

  console.log("\n=================================================");
  console.log(`Summary: ${passed} passed, ${failed} failed`);
  console.log("=================================================");
  if (failed > 0) process.exit(1);
}

main().catch(err => {
  console.error("Audit script failed:", err);
  process.exit(1);
});
