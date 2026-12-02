import { describe, expect, it } from "vitest";
import { OUSD } from "../../src/chains/tempo";
import { RejectedRequest } from "../../src/http/errors";
import { quoteVotes } from "../../src/vote/quote";

const PRICE_PER_VOTE = 31_572n;
const RICH_BALANCE = 1_000_000_000n;

const rejectionFor = (payment: bigint, pricePerVote: bigint, voterBalance: bigint): RejectedRequest => {
  try {
    quoteVotes(payment, { pricePerVote, voterBalance }, OUSD);
  } catch (error) {
    if (error instanceof RejectedRequest) return error;
    throw error;
  }
  throw new Error("expected the quote to be rejected");
};

describe("quoteVotes", () => {
  it("buys as many whole votes as the payment covers and charges only for those", () => {
    const quote = quoteVotes(100_000n, { pricePerVote: PRICE_PER_VOTE, voterBalance: RICH_BALANCE }, OUSD);

    expect(quote).toEqual({ votes: 3n, pricePerVote: PRICE_PER_VOTE, cost: 94_716n });
  });

  it("spends the whole payment when it is an exact multiple of the price", () => {
    const quote = quoteVotes(PRICE_PER_VOTE * 5n, { pricePerVote: PRICE_PER_VOTE, voterBalance: RICH_BALANCE }, OUSD);

    expect(quote).toMatchObject({ votes: 5n, cost: PRICE_PER_VOTE * 5n });
  });

  it("rejects a payment that cannot buy one vote and reports the price", () => {
    const rejection = rejectionFor(PRICE_PER_VOTE - 1n, PRICE_PER_VOTE, RICH_BALANCE);

    expect(rejection).toMatchObject({
      code: "payment_below_vote_price",
      status: 422,
      details: { pricePerVote: "0.031572" },
    });
  });

  it("rejects a wallet that holds less than the votes cost", () => {
    const rejection = rejectionFor(100_000n, PRICE_PER_VOTE, 94_715n);

    expect(rejection).toMatchObject({
      code: "insufficient_balance",
      status: 422,
      details: { balance: "0.094715", cost: "0.094716" },
    });
  });

  it("accepts a wallet that holds exactly the cost", () => {
    expect(quoteVotes(100_000n, { pricePerVote: PRICE_PER_VOTE, voterBalance: 94_716n }, OUSD).votes).toBe(3n);
  });

  it("rejects a contest that reports a zero price", () => {
    expect(rejectionFor(100_000n, 0n, RICH_BALANCE)).toMatchObject({ code: "unsupported_contest" });
  });
});
