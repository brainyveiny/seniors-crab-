CREATE TABLE IF NOT EXISTS matrix_enrollment (
 tenant_id text NOT NULL, seniors_user_id text NOT NULL, role text NOT NULL CHECK(role IN ('student','teacher','parent')),
 matrix_user_id text NOT NULL, device_id text NOT NULL, token_box text NOT NULL, device_digest text,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','revoked')),
 ed25519 text, curve25519 text, master_key text, approved_by text, approved_at timestamptz, upstream_revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,seniors_user_id,device_id), UNIQUE(matrix_user_id,device_id)
);
ALTER TABLE matrix_enrollment ADD COLUMN IF NOT EXISTS device_digest text;
CREATE INDEX IF NOT EXISTS matrix_enrollment_lookup ON matrix_enrollment(matrix_user_id,status);
CREATE TABLE IF NOT EXISTS matrix_room_registry (
 tenant_id text NOT NULL, member_a text NOT NULL, member_b text NOT NULL, room_id text NOT NULL UNIQUE,
 PRIMARY KEY(tenant_id,member_a,member_b), CHECK(member_a<member_b)
);
CREATE TABLE IF NOT EXISTS matrix_metadata_report (
 tenant_id text NOT NULL, reporter_id text NOT NULL, subject_id text NOT NULL, room_id text NOT NULL,
 event_id text NOT NULL, reason text NOT NULL CHECK(reason IN ('bullying','inappropriate','harassment','unsafe','other')),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,reporter_id,event_id)
);
CREATE TABLE IF NOT EXISTS matrix_enrollment_audit (
 tenant_id text NOT NULL,seniors_user_id text NOT NULL,device_id text NOT NULL,
 action text NOT NULL CHECK(action IN ('approved','revoked')),reviewer_id text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON matrix_enrollment,matrix_room_registry,matrix_metadata_report,matrix_enrollment_audit FROM PUBLIC;
-- Designated reviewers must be provisioned by a separately authenticated
-- school operator. Never inferred from generic school-admin access alone.
CREATE TABLE IF NOT EXISTS matrix_safeguarding_reviewer (
 tenant_id text NOT NULL, reviewer_id text NOT NULL, assigned_by text NOT NULL,
 active boolean NOT NULL DEFAULT true, assigned_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,reviewer_id)
);
CREATE TABLE IF NOT EXISTS matrix_report_access_audit (
 tenant_id text NOT NULL, reviewer_id text NOT NULL, reporter_id text NOT NULL,
 event_id text NOT NULL, access_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON matrix_safeguarding_reviewer,matrix_report_access_audit FROM PUBLIC;
