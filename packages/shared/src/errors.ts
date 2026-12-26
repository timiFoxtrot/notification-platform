/** Might work if retried (timeouts, 5xx from a provider). */
export class TransientError extends Error { }

/** Will never work (invalid recipient, malformed data). Do not retry. */
export class PermanentError extends Error { }