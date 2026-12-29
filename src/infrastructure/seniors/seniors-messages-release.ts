/** One fail-closed gate for navigation, pages, and authenticated APIs.
 *  Release approval must never be implied by enabling infrastructure flags.
 */
export function messagesReleaseEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.SENIORS_MESSAGES_RELEASE_APPROVED === "1"
    && env.SENIORS_MESSAGES_POLICY_ENABLED === "1"
    && env.SENIORS_MATRIX_GATEWAY_ENABLED === "1";
}
