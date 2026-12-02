import { formatUnits } from "viem";
import type { VoteToken } from "../chains/types";
import type { VotingSnapshot } from "../contest/types";
import { RejectedRequest } from "../http/errors";
import type { VoteQuote } from "./types";

export const quoteVotes = (
  payment: bigint,
  { pricePerVote, voterBalance }: VotingSnapshot,
  voteToken: VoteToken,
): VoteQuote => {
  const amount = (units: bigint) => formatUnits(units, voteToken.decimals);

  if (pricePerVote <= 0n)
    throw new RejectedRequest("unsupported_contest", "This contest reports no vote price", 422);

  const votes = payment / pricePerVote;
  if (votes === 0n)
    throw new RejectedRequest(
      "payment_below_vote_price",
      `One vote costs ${amount(pricePerVote)} ${voteToken.symbol} right now`,
      422,
      { pricePerVote: amount(pricePerVote) },
    );

  const cost = votes * pricePerVote;
  if (voterBalance < cost)
    throw new RejectedRequest(
      "insufficient_balance",
      `The wallet holds ${amount(voterBalance)} ${voteToken.symbol} and these votes cost ${amount(cost)}`,
      422,
      { balance: amount(voterBalance), cost: amount(cost) },
    );

  return { votes, pricePerVote, cost };
};
