/** Display-only demo eligibility. Never use this as an API authorization gate. */
export function isStudentDemoPreview(tenant: string, session: { tenant: string; role: string; email: string }): boolean {
  return tenant === "riverside-demo" && session.tenant === tenant && session.role === "student" && session.email === "student1@riverside-demo.edu";
}
