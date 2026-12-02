import { formatUnits } from "viem";
import type { VoteToken } from "../chains/types";
import type { VotingSnapshot } from "../contest/types";
import { RejectedRequest } from "../http/errors";
import type { VoteQuote } from "./types";

export const QUOTE_HOLD_SECONDS = 300n;

export const quoteVotes = (
  payment: bigint,
  { pricePerVote, maxPricePerVote, priceHeldUntil, voterBalance }: VotingSnapshot,
  voteToken: VoteToken,
): VoteQuote => {
  const amount = (units: bigint) => formatUnits(units, voteToken.decimals);

  if (pricePerVote <= 0n)
    throw new RejectedRequest("unsupported_contest", "This contest reports no vote price", 422);
  if (maxPricePerVote < pricePerVote)
    throw new RejectedRequest("unsupported_contest", "This contest's vote price does not only rise", 422);

  const votes = payment / maxPricePerVote;
  if (votes === 0n)
    throw new RejectedRequest(
      "payment_below_vote_price",
      `One vote costs up to ${amount(maxPricePerVote)} ${voteToken.symbol} before this quote expires`,
      422,
      { pricePerVote: amount(pricePerVote), maxPricePerVote: amount(maxPricePerVote) },
    );

  const cost = votes * pricePerVote;
  const maxCost = votes * maxPricePerVote;
  if (voterBalance < maxCost)
    throw new RejectedRequest(
      "insufficient_balance",
      `The wallet holds ${amount(voterBalance)} ${voteToken.symbol} and these votes can cost up to ${amount(maxCost)}`,
      422,
      { balance: amount(voterBalance), maxCost: amount(maxCost) },
    );

  return { votes, pricePerVote, cost, maxCost, validUntil: priceHeldUntil };
};
