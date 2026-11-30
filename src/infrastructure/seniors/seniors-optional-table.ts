/**
 * Helpers for features whose tables arrive through a migration that may not
 * have been applied yet. Prisma throws P2021 ("table does not exist") or P2022
 * ("column does not exist") in that case; callers translate it into a calm
 * "not set up yet" state instead of a 500.
 */
export class FeatureNotSetUpError extends Error {
  constructor(readonly feature: string) {
    super(`${feature} is not set up for this school yet. Ask your administrator to apply the latest database migration.`);
    this.name = "FeatureNotSetUpError";
  }
}

export function isMissingTableError(error: unknown, ...names: string[]): boolean {
  const code = (error as { code?: string } | null)?.code;
  if (code === "P2021" || code === "P2022") return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/relation .* does not exist|table .* does not exist|column .* does not exist/i.test(message)) {
    return names.length === 0 || names.some((n) => message.includes(n));
  }
  return false;
}

/** Run `fn`; if the backing table is missing, throw FeatureNotSetUpError. */
export async function withOptionalTable<T>(
  feature: string,
  tables: string[],
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isMissingTableError(error, ...tables)) throw new FeatureNotSetUpError(feature);
    throw error;
  }
}

/** Run `fn`; if the backing table is missing, return `fallback` instead. */
export async function orFallbackIfMissing<T>(
  tables: string[],
  fallback: T,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isMissingTableError(error, ...tables)) return fallback;
    throw error;
  }
}
