import type { ErrorCode } from "./types";

const NO_STORE = { "Cache-Control": "no-store" };

export const jsonResponse = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...NO_STORE },
  });

export const errorResponse = (
  error: ErrorCode,
  message: string,
  status: number,
  details: Record<string, unknown> = {},
): Response => jsonResponse({ error, message, ...details }, status);
