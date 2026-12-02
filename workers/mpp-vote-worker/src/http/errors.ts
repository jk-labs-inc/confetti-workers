import type { ErrorCode } from "./types";

export class RejectedRequest extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: number,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "RejectedRequest";
  }
}
