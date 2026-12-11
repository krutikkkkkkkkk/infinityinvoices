/**
 * An error whose message is written for the person using the app (a limit reached, a record not
 * found, invalid input). Callers that answer someone outside the dashboard, such as the MCP server,
 * show these messages and replace every other error with a generic one, so database or provider
 * details never leak.
 */
export class UserError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "UserError"
  }
}

/** Strips the `PRO_REQUIRED:` / `USAGE_LIMIT_EXCEEDED:` code the dashboard UI keys on. */
export function plainMessage(message: string): string {
  return message.replace(/^[A-Z_]+:/, "")
}
