import { getAddress, isAddress, maxUint256, parseUnits } from "viem";
import { VOTE_CHAINS, voteChainNamed } from "../chains/tempo";
import type { VoteToken } from "../chains/types";
import type { ParsedVoteRequest } from "./types";

const WHOLE_NUMBER = /^\d{1,78}$/;
const MAX_PAYMENT_WHOLE_DIGITS = 12;

const invalid = (message: string): ParsedVoteRequest => ({ valid: false, message });

const parseProposalId = (value: unknown): bigint | null => {
  if (typeof value !== "string" || !WHOLE_NUMBER.test(value)) return null;
  const proposalId = BigInt(value);
  return proposalId <= maxUint256 ? proposalId : null;
};

const parsePayment = (value: unknown, voteToken: VoteToken): bigint | null => {
  const text = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof text !== "string") return null;

  const decimalAmount = new RegExp(
    `^\\d{1,${MAX_PAYMENT_WHOLE_DIGITS}}(\\.\\d{1,${voteToken.decimals}})?$`,
  );
  if (!decimalAmount.test(text)) return null;

  const payment = parseUnits(text, voteToken.decimals);
  return payment > 0n ? payment : null;
};

export const parseVoteRequest = (body: Record<string, unknown> | null): ParsedVoteRequest => {
  if (!body) return invalid("The body must be a JSON object");

  const { chain, contestAddress, proposalId, payment } = body;

  const voteChain = typeof chain === "string" ? voteChainNamed(chain) : undefined;
  if (!voteChain)
    return invalid(`chain must be one of: ${VOTE_CHAINS.map(({ name }) => name).join(", ")}`);

  if (typeof contestAddress !== "string" || !isAddress(contestAddress, { strict: false }))
    return invalid("contestAddress must be a 0x address");

  const parsedProposalId = parseProposalId(proposalId);
  if (parsedProposalId === null)
    return invalid("proposalId must be the entry id as a string of digits");

  const parsedPayment = parsePayment(payment, voteChain.voteToken);
  if (parsedPayment === null)
    return invalid(
      `payment must be the ${voteChain.voteToken.symbol} amount to spend, above zero, with at most ${voteChain.voteToken.decimals} decimals, for example "2.50"`,
    );

  return {
    valid: true,
    voteRequest: {
      voteChain,
      contestAddress: getAddress(contestAddress),
      proposalId: parsedProposalId,
      payment: parsedPayment,
    },
  };
};
