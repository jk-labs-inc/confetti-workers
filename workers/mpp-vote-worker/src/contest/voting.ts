import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  erc20Abi,
  isAddressEqual,
} from "viem";
import type { TempoClient } from "../chains/types";
import { RejectedRequest } from "../http/errors";
import { CONTEST_ABI } from "./abi";
import type { ContestStateName, VotingLookup, VotingSnapshot } from "./types";

const CONTEST_STATES: readonly ContestStateName[] = [
  "not_started",
  "active",
  "canceled",
  "queued",
  "completed",
];

const isContractAnswer = (error: unknown): boolean =>
  error instanceof BaseError &&
  error.walk(
    (cause) =>
      cause instanceof ContractFunctionRevertedError || cause instanceof ContractFunctionZeroDataError,
  ) !== null;

const chainUnavailable = (description: string, error: unknown): RejectedRequest => {
  console.error(`${description} failed`, error instanceof BaseError ? error.shortMessage : error);
  return new RejectedRequest("chain_unavailable", "The chain could not be reached, try again", 503);
};

const unsupportedContest = (): RejectedRequest =>
  new RejectedRequest(
    "unsupported_contest",
    "This address is not a Confetti contest that takes votes in the chain's vote token",
    422,
  );

const contestRead = async <T>(description: string, read: Promise<T>): Promise<T> => {
  try {
    return await read;
  } catch (error) {
    throw isContractAnswer(error) ? unsupportedContest() : chainUnavailable(description, error);
  }
};

const priceRead = async (read: Promise<bigint>): Promise<bigint | null> => {
  try {
    return await read;
  } catch (error) {
    if (isContractAnswer(error)) return null;
    throw chainUnavailable("vote price read", error);
  }
};

const balanceRead = async (read: Promise<bigint>): Promise<bigint> => {
  try {
    return await read;
  } catch (error) {
    throw chainUnavailable("vote token balance read", error);
  }
};

export const readVotingSnapshot = async (
  client: TempoClient,
  { contestAddress, proposalId, voter, voteToken }: VotingLookup,
): Promise<VotingSnapshot> => {
  const contest = { address: contestAddress, abi: CONTEST_ABI } as const;

  const [stateIndex, voteCurrency, proposal, isProposalDeleted, pricePerVote, voterBalance] =
    await Promise.all([
      contestRead("contest state read", client.readContract({ ...contest, functionName: "state" })),
      contestRead(
        "vote currency read",
        client.readContract({ ...contest, functionName: "voteCurrency" }),
      ),
      contestRead(
        "proposal read",
        client.readContract({ ...contest, functionName: "getProposal", args: [proposalId] }),
      ),
      contestRead(
        "deleted proposal read",
        client.readContract({ ...contest, functionName: "proposalIsDeleted", args: [proposalId] }),
      ),
      priceRead(client.readContract({ ...contest, functionName: "currentPricePerVote" })),
      balanceRead(
        client.readContract({
          address: voteToken.address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [voter],
        }),
      ),
    ]);

  if (!isAddressEqual(voteCurrency, voteToken.address)) throw unsupportedContest();

  const state = CONTEST_STATES[stateIndex];
  if (state !== "active" || pricePerVote === null)
    throw new RejectedRequest("voting_not_open", "Voting is not open on this contest", 409, {
      contestState: state ?? "unknown",
    });

  if (!proposal.exists || isProposalDeleted)
    throw new RejectedRequest("proposal_not_found", "This contest has no such entry", 404);

  return { pricePerVote, voterBalance };
};
