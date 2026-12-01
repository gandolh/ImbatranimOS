export interface Caller {
  readonly subject: string;
  readonly username: string;
  readonly sid: string;
}

export class AuthenticationError extends Error {
  override readonly name: string = "AuthenticationError";
  readonly statusCode = 401;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
  }
}
