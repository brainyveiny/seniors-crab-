/** Retry only a known rolled-back Prisma transaction, never a transport failure
 * whose commit status is ambiguous. The callback must contain DB work only. */
export async function retrySerializable<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== "P2034" || attempt >= 3) throw error;
      await new Promise<void>((resolve) => setTimeout(resolve, 25 * attempt));
    }
  }
}
