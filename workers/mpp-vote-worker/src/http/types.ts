import type { Settings } from "../config/types";

export type ErrorCode =
  | "invalid_request"
  | "unsupported_contest"
  | "voting_not_open"
  | "proposal_not_found"
  | "payment_below_vote_price"
  | "insufficient_balance"
  | "vote_would_revert"
  | "chain_unavailable"
  | "server_misconfigured"
  | "not_found"
  | "internal_error";

export interface RouteContext {
  request: Request;
  settings: Settings;
}

export type RouteHandler = (context: RouteContext) => Promise<Response>;
