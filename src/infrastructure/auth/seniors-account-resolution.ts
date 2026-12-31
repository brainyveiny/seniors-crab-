/**
 * Email-only sign-in resolution.
 *
 * The login form asks only for email + password. Role and school come from
 * the account record(s) stored for that email — never from a school code
 * typed by the user. When the same email (and, at login, the same password)
 * matches accounts at more than one school, pick deterministically:
 *   1. an active school over a suspended one,
 *   2. a school whose custom domain matches the email domain,
 *   3. the most recently used account (lastLoginAt),
 *   4. the earliest-created account (joinedAt) as the primary.
 * Callers log the ambiguity (count only) so duplicate-email accounts can be
 * cleaned up; going forward, account creation should keep one email to one
 * school/role wherever possible.
 */
export type ResolvableSeniorsAccount = {
  lastLoginAt: Date | null;
  joinedAt: Date;
  tenant: { status: string; customDomain?: string | null };
};

function emailDomain(email: string): string {
  return email.split("@")[1]?.trim().toLowerCase() ?? "";
}

function schoolDomain(account: ResolvableSeniorsAccount): string {
  return (account.tenant.customDomain ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];
}

export function pickPrimarySeniorsAccount<T extends ResolvableSeniorsAccount>(
  accounts: T[],
  email: string,
): T {
  const domain = emailDomain(email);
  return [...accounts].sort((a, b) => {
    const activeA = a.tenant.status === "suspended" ? 1 : 0;
    const activeB = b.tenant.status === "suspended" ? 1 : 0;
    if (activeA !== activeB) return activeA - activeB;

    const domainA = domain && schoolDomain(a) === domain ? 0 : 1;
    const domainB = domain && schoolDomain(b) === domain ? 0 : 1;
    if (domainA !== domainB) return domainA - domainB;

    const loginA = a.lastLoginAt?.getTime() ?? 0;
    const loginB = b.lastLoginAt?.getTime() ?? 0;
    if (loginA !== loginB) return loginB - loginA;

    return a.joinedAt.getTime() - b.joinedAt.getTime();
  })[0];
}
