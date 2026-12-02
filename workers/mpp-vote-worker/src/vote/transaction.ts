import {
  BaseError,
  encodeFunctionData,
  erc20Abi,
  ExecutionRevertedError,
  type Address,
} from "viem";
import { Transaction } from "viem/tempo";
import type { TempoClient, VoteChain } from "../chains/types";
import { CONTEST_ABI } from "../contest/abi";
import { RejectedRequest } from "../http/errors";
import type { UnsignedVote, VoteCall, VoteQuote, VoteRequest } from "./types";

const VOTE_UNITS_PER_WHOLE_VOTE = 10n ** 18n;
const NO_VALUE = "0x0";
const PROTOCOL_NONCE_KEY = 0n;

const approveCall = (voteChain: VoteChain, contestAddress: Address, units: bigint): VoteCall => ({
  to: voteChain.voteToken.address,
  value: NO_VALUE,
  data: encodeFunctionData({
    abi: erc20Abi,
    functionName: "approve",
    args: [contestAddress, units],
  }),
});

export const voteCalls = (
  { voteChain, contestAddress, proposalId }: VoteRequest,
  { votes, maxCost }: VoteQuote,
): VoteCall[] => [
  approveCall(voteChain, contestAddress, maxCost),
  {
    to: contestAddress,
    value: NO_VALUE,
    data: encodeFunctionData({
      abi: CONTEST_ABI,
      functionName: "castVote",
      args: [proposalId, votes * VOTE_UNITS_PER_WHOLE_VOTE],
    }),
  },
  approveCall(voteChain, contestAddress, 0n),
];

const prepareFailure = (error: unknown): RejectedRequest => {
  const reverted =
    error instanceof BaseError &&
    error.walk((cause) => cause instanceof ExecutionRevertedError) !== null;
  if (reverted)
    return new RejectedRequest(
      "vote_would_revert",
      "The vote would fail if sent now. The price may have just changed, or the wallet cannot cover the network fee",
      409,
    );

  console.error("vote transaction preparation failed", error instanceof BaseError ? error.shortMessage : error);
  return new RejectedRequest("chain_unavailable", "The chain could not be reached, try again", 503);
};

export const prepareUnsignedVote = async (
  client: TempoClient,
  voteChain: VoteChain,
  voter: Address,
  calls: VoteCall[],
): Promise<UnsignedVote> => {
  const prepared = await client
    .prepareTransactionRequest({
      account: voter,
      calls: calls.map(({ to, data }) => ({ to, data })),
      nonceKey: PROTOCOL_NONCE_KEY,
    })
    .catch((error: unknown) => {
      throw prepareFailure(error);
    });

  const { gas, maxFeePerGas, maxPriorityFeePerGas } = prepared;
  const nonce = Number(prepared.nonce);

  const serialized = await Transaction.serialize({
    type: "tempo",
    chainId: voteChain.chain.id,
    calls: calls.map(({ to, data }) => ({ to, data })),
    gas,
    maxFeePerGas,
    maxPriorityFeePerGas,
    nonce,
    nonceKey: PROTOCOL_NONCE_KEY,
  });

  return {
    transaction: {
      type: "0x76",
      chainId: voteChain.chain.id,
      from: voter,
      nonce,
      nonceKey: PROTOCOL_NONCE_KEY.toString(),
      gas: gas.toString(),
      maxFeePerGas: maxFeePerGas.toString(),
      maxPriorityFeePerGas: maxPriorityFeePerGas.toString(),
      calls,
    },
    serialized,
  };
};
