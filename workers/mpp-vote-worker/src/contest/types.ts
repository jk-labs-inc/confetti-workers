import type { Address } from "viem";
import type { VoteToken } from "../chains/types";

export type ContestStateName = "not_started" | "active" | "canceled" | "queued" | "completed";

export interface VotingLookup {
  contestAddress: Address;
  proposalId: bigint;
  voter: Address;
  voteToken: VoteToken;
}

export interface VotingSnapshot {
  pricePerVote: bigint;
  voterBalance: bigint;
}
