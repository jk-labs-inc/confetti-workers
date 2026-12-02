import type { Address } from "viem";
import type { VoteToken } from "../chains/types";

export type ContestStateName = "not_started" | "active" | "canceled" | "queued" | "completed";

export interface VotingLookup {
  contestAddress: Address;
  proposalId: bigint;
  voter: Address;
  voteToken: VoteToken;
  priceHoldSeconds: bigint;
}

export interface VotingSnapshot {
  pricePerVote: bigint;
  maxPricePerVote: bigint;
  priceHeldUntil: bigint;
  voterBalance: bigint;
}
