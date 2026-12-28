// Verify the complete migration chain against disposable in-memory PostgreSQL.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const db = new PGlite();
try {
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE authenticator; CREATE ROLE service_role;");
  const root = new URL("../prisma/migrations/", import.meta.url);
  const folders = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  for (const folder of folders) {
    await db.exec(readFileSync(new URL(folder + "/migration.sql", root), "utf8"));
    console.log("PASS", folder);
  }
  for (const [table, column, type] of [["SeniorsAssignment","maxMarks","integer"],["SeniorsAssignmentSubmission","corrections","jsonb"],["SeniorsQuizAttempt","quizVersion","timestamp without time zone"]]) {
    const result = await db.query("SELECT data_type FROM information_schema.columns WHERE table_name=$1 AND column_name=$2", [table,column]);
    assert.equal(result.rows[0]?.data_type,type);
  }
} finally {
  await db.close();
}
