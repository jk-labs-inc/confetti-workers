import { formatUnits } from "viem";
import { checkAgentWallet } from "../agentProof/mpp";
import { chainClient } from "../chains/tempo";
import { readVotingSnapshot } from "../contest/voting";
import { readJsonObject } from "../http/requests";
import { errorResponse, jsonResponse } from "../http/responses";
import type { RouteContext } from "../http/types";
import { QUOTE_HOLD_SECONDS, quoteVotes } from "../vote/quote";
import { parseVoteRequest } from "../vote/request";
import { prepareUnsignedVote, voteCalls } from "../vote/transaction";

const MILLISECONDS_PER_SECOND = 1000;

export const handleVote = async ({ request, settings }: RouteContext): Promise<Response> => {
  const parsed = parseVoteRequest(await readJsonObject(request.clone()));
  if (!parsed.valid) return errorResponse("invalid_request", parsed.message, 400);

  const { voteRequest } = parsed;
  const { voteChain, contestAddress, proposalId, payment } = voteRequest;
  const { voteToken } = voteChain;

  const agentWallet = await checkAgentWallet(request, voteChain, settings);
  if (!agentWallet.verified) return agentWallet.challenge;

  const voter = agentWallet.wallet;
  const client = chainClient(voteChain, settings);
  const snapshot = await readVotingSnapshot(client, {
    contestAddress,
    proposalId,
    voter,
    voteToken,
    priceHoldSeconds: QUOTE_HOLD_SECONDS,
  });
  const quote = quoteVotes(payment, snapshot, voteToken);
  const unsignedVote = await prepareUnsignedVote(client, voteChain, voter, voteCalls(voteRequest, quote));

  const amount = (units: bigint) => formatUnits(units, voteToken.decimals);

  return agentWallet.withReceipt(
    jsonResponse(
      {
        chain: voteChain.name,
        chainId: voteChain.chain.id,
        contestAddress,
        proposalId: proposalId.toString(),
        voter,
        votes: quote.votes.toString(),
        currency: voteToken.symbol,
        pricePerVote: amount(quote.pricePerVote),
        cost: amount(quote.cost),
        maxCost: amount(quote.maxCost),
        validUntil: new Date(Number(quote.validUntil) * MILLISECONDS_PER_SECOND).toISOString(),
        unsignedTransaction: unsignedVote.serialized,
        transaction: unsignedVote.transaction,
      },
      200,
    ),
  );
};
