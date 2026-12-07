import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { hash } from "bcryptjs";

const connectionString = process.env.DATABASE_URL || "";
const email = process.env.SUPER_ADMIN_EMAIL || "";
const password = process.env.SUPER_ADMIN_PASSWORD || "";
const hostname = connectionString ? new URL(connectionString).hostname : "";
if (process.env.SENIORS_ISOLATED_TEST_DB !== "1" ||
    !["127.0.0.1", "localhost"].includes(hostname) ||
    !email.endsWith("@example.test") || password.length < 16) {
  throw new Error("Use a disposable loopback database and synthetic administrator.");
}
const db = new Client({ connectionString });
await db.connect();
try {
  await db.query(
    'insert into "PlatformSuperAdmin"(id,"fullName",email,"passwordHash","updatedAt") values ($1,$2,$3,$4,now())',
    [randomUUID(), "Pitch Fixture Admin", email, await hash(password, 10)],
  );
} finally {
  await db.end();
}
