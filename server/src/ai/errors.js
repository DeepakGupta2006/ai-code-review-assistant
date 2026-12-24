// Errors from the AI stage. The message is safe to show to the user.
export class AiError extends Error {
  constructor(kind, message) {
    super(message)
    this.kind = kind
  }
}

const STATUS = { not_configured: 503, rate_limit: 429, timeout: 504 }
export const statusFor = (err) => STATUS[err.kind] || 502
