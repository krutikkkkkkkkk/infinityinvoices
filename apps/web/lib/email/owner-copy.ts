import "server-only"

import { authUsers, db, eq } from "@infinity/db"

const EMAIL_REGEX = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/

/**
 * The address that gets a copy (Cc) of every email sent to a client on the user's behalf: the
 * business email from Settings, or else the account's login email. Returns undefined when there is
 * no valid address or it is the recipient itself, so nobody gets the same email twice.
 *
 * Works without a session (the cron sends reminders), so it reads by `userId`; callers must already
 * be acting for that user.
 */
export async function ownerCopyAddress(
  userId: string,
  profileEmail: string | null | undefined,
  recipient: string
): Promise<string | undefined> {
  let address = profileEmail?.trim() || ""
  if (!EMAIL_REGEX.test(address)) {
    const [account] = await db.select({ email: authUsers.email }).from(authUsers).where(eq(authUsers.id, userId)).limit(1)
    address = account?.email?.trim() || ""
  }
  if (!EMAIL_REGEX.test(address)) return undefined
  if (address.toLowerCase() === recipient.trim().toLowerCase()) return undefined
  return address
}
