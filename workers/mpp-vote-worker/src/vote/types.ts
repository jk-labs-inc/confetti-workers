import type { Address, Hex } from "viem";
import type { VoteChain } from "../chains/types";

export interface VoteRequest {
  voteChain: VoteChain;
  contestAddress: Address;
  proposalId: bigint;
  payment: bigint;
}

export type ParsedVoteRequest =
  | { valid: true; voteRequest: VoteRequest }
  | { valid: false; message: string };

export interface VoteQuote {
  votes: bigint;
  pricePerVote: bigint;
  cost: bigint;
  maxCost: bigint;
  validUntil: bigint;
}

export interface VoteCall {
  to: Address;
  value: Hex;
  data: Hex;
}

export interface UnsignedVoteTransaction {
  type: "0x76";
  chainId: number;
  from: Address;
  nonce: number;
  nonceKey: string;
  gas: string;
  maxFeePerGas: string;
  maxPriorityFeePerGas: string;
  calls: VoteCall[];
}

export interface UnsignedVote {
  transaction: UnsignedVoteTransaction;
  serialized: Hex;
}
