const BASE_URL = "https://seniors-crab.vercel.app";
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

async function run() {
  console.log("=================================================================");
  console.log("VERIFYING LIVE VERCEL PRODUCTION DEPLOYMENT: " + BASE_URL);
  console.log("=================================================================\n");

  // 1. Public landing
  console.log("1. Public Pages & Logins");
  const publicPages = [
    ["School Site Home", `/riverside-demo`],
    ["Role Selection Login Page", `/riverside-demo/login`],
    ["Student Login Page", `/riverside-demo/login/student`],
    ["Teacher Login Page", `/riverside-demo/login/teacher`],
    ["School Admin Login Page", `/riverside-demo/login/school`],
    ["Parent Login Page", `/riverside-demo/login/parent`],
  ];
  for (const [name, path] of publicPages) {
    const res = await request(new SessionJar(), path);
    report(res.status === 200, name, `status: ${res.status}`);
  }

  // 2. Student Role
  console.log("\n2. Student Live Role & Backing APIs");
  const studentJar = new SessionJar();
  const studentLogin = await request(studentJar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "student1@riverside-demo.edu",
      password: "demo1234",
      role: "student",
    },
  });
  report(studentLogin.status === 200 && studentLogin.json?.ok, "Student Live Login", `name: ${studentLogin.json?.user?.fullName}`);

  const studentPages = [
    ["Home Page", `/riverside-demo/student/home`],
    ["Learn Page", `/riverside-demo/student/learn`],
    ["Classes Page", `/riverside-demo/student/classes`],
    ["Exam Prep Page", `/riverside-demo/student/exam-prep`],
    ["Previous Papers Page", `/riverside-demo/student/papers`],
    ["Homework Page", `/riverside-demo/student/homework`],
    ["Leaderboard Page", `/riverside-demo/student/leaderboard`],
    ["Timetable Page", `/riverside-demo/student/timetable`],
    ["Progress Analytics", `/riverside-demo/student/progress`],
  ];
  for (const [name, path] of studentPages) {
    const res = await request(studentJar, path);
    report(res.status === 200, `Student ${name}`, `status: ${res.status}`);
  }

  const studentApis = [
    ["Home API (Supabase data)", `/api/tenants/riverside-demo/seniors/student/page?view=home`],
    ["Learn API (Curriculum tree)", `/api/tenants/riverside-demo/seniors/student/page?view=learn`],
    ["Exam Prep API (Exams & topics)", `/api/tenants/riverside-demo/seniors/student/page?view=exam-prep`],
    ["Papers API (Previous papers)", `/api/tenants/riverside-demo/seniors/student/papers`],
  ];
  for (const [name, path] of studentApis) {
    const res = await request(studentJar, path);
    report(res.status === 200 && res.json?.ok, `Student ${name}`, `status: ${res.status}`);
  }

  // 3. Teacher Role
  console.log("\n3. Teacher Live Role");
  const teacherJar = new SessionJar();
  const teacherLogin = await request(teacherJar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "sharma@riverside-demo.edu",
      password: "demo1234",
      role: "teacher",
    },
  });
  report(teacherLogin.status === 200 && teacherLogin.json?.ok, "Teacher Live Login", `name: ${teacherLogin.json?.user?.fullName}`);

  const teacherPages = [
    ["Dashboard Page", `/riverside-demo/teacher/dashboard`],
    ["Assignments Page", `/riverside-demo/teacher/assignments`],
    ["Attendance Page", `/riverside-demo/teacher/attendance`],
    ["Classwork Page", `/riverside-demo/teacher/classwork`],
    ["Quizzes Page", `/riverside-demo/teacher/quizzes`],
  ];
  for (const [name, path] of teacherPages) {
    const res = await request(teacherJar, path);
    report(res.status === 200, `Teacher ${name}`, `status: ${res.status}`);
  }

  // 4. School Admin Role
  console.log("\n4. School Admin Live Role");
  const adminJar = new SessionJar();
  const adminLogin = await request(adminJar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "admin@riverside-demo.edu",
      password: "demo1234",
      role: "school-admin",
    },
  });
  report(adminLogin.status === 200 && adminLogin.json?.ok, "School Admin Live Login", `name: ${adminLogin.json?.user?.fullName}`);

  const adminPages = [
    ["Dashboard Page", `/riverside-demo/school-admin/dashboard`],
    ["Classwork Section", `/riverside-demo/school-admin/classwork`],
    ["Timetable Section", `/riverside-demo/school-admin/timetable`],
  ];
  for (const [name, path] of adminPages) {
    const res = await request(adminJar, path);
    report(res.status === 200, `School Admin ${name}`, `status: ${res.status}`);
  }

  // 5. Parent Role
  console.log("\n5. Parent Live Role");
  const parentJar = new SessionJar();
  const parentLogin = await request(parentJar, `/api/auth/seniors/login`, {
    method: "POST",
    body: {
      tenant: TENANT,
      email: "parent1@riverside-demo.edu",
      password: "demo1234",
      role: "parent",
    },
  });
  report(parentLogin.status === 200 && parentLogin.json?.ok, "Parent Live Login", `name: ${parentLogin.json?.user?.fullName}`);

  const parentPages = [
    ["Dashboard Page", `/riverside-demo/parent/dashboard`],
    ["Children Page", `/riverside-demo/parent/children`],
    ["Attendance Page", `/riverside-demo/parent/attendance`],
  ];
  for (const [name, path] of parentPages) {
    const res = await request(parentJar, path);
    report(res.status === 200, `Parent ${name}`, `status: ${res.status}`);
  }

  console.log("\n=================================================================");
  console.log(`LIVE PRODUCTION RESULT: ${passed} passed, ${failed} failed`);
  console.log("=================================================================");
}

run().catch(console.error);
