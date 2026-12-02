import { describe, expect, it } from "vitest";
import { OUSD } from "../../src/chains/tempo";
import type { VotingSnapshot } from "../../src/contest/types";
import { RejectedRequest } from "../../src/http/errors";
import { quoteVotes } from "../../src/vote/quote";

const PRICE_PER_VOTE = 31_572n;
const MAX_PRICE_PER_VOTE = 31_607n;
const PRICE_HELD_UNTIL = 1_796_223_300n;
const RICH_BALANCE = 1_000_000_000n;

const snapshot = (overrides: Partial<VotingSnapshot> = {}): VotingSnapshot => ({
  pricePerVote: PRICE_PER_VOTE,
  maxPricePerVote: MAX_PRICE_PER_VOTE,
  priceHeldUntil: PRICE_HELD_UNTIL,
  voterBalance: RICH_BALANCE,
  ...overrides,
});

const rejectionFor = (payment: bigint, overrides: Partial<VotingSnapshot>): RejectedRequest => {
  try {
    quoteVotes(payment, snapshot(overrides), OUSD);
  } catch (error) {
    if (error instanceof RejectedRequest) return error;
    throw error;
  }
  throw new Error("expected the quote to be rejected");
};

describe("quoteVotes", () => {
  it("buys whole votes at the highest price before the quote expires and reports today's cost", () => {
    const quote = quoteVotes(100_000n, snapshot(), OUSD);

    expect(quote).toEqual({
      votes: 3n,
      pricePerVote: PRICE_PER_VOTE,
      cost: 94_716n,
      maxCost: 94_821n,
      validUntil: PRICE_HELD_UNTIL,
    });
  });

  it("buys one vote fewer when the price would rise past the payment before the quote expires", () => {
    const quote = quoteVotes(PRICE_PER_VOTE * 5n, snapshot(), OUSD);

    expect(quote).toMatchObject({ votes: 4n, maxCost: MAX_PRICE_PER_VOTE * 4n });
  });

  it("spends the whole payment when the price holds and the payment is an exact multiple", () => {
    const quote = quoteVotes(PRICE_PER_VOTE * 5n, snapshot({ maxPricePerVote: PRICE_PER_VOTE }), OUSD);

    expect(quote).toMatchObject({ votes: 5n, cost: PRICE_PER_VOTE * 5n, maxCost: PRICE_PER_VOTE * 5n });
  });

  it("never lets the most the votes can cost exceed the payment", () => {
    for (const payment of [31_607n, 63_214n, 100_000n, 157_860n, 999_999n]) {
      expect(quoteVotes(payment, snapshot(), OUSD).maxCost).toBeLessThanOrEqual(payment);
    }
  });

  it("rejects a payment that covers one vote now but not at the highest price, and reports both prices", () => {
    const rejection = rejectionFor(31_600n, {});

    expect(rejection).toMatchObject({
      code: "payment_below_vote_price",
      status: 422,
      details: { pricePerVote: "0.031572", maxPricePerVote: "0.031607" },
    });
  });

  it("rejects a wallet that holds less than the most the votes can cost", () => {
    const rejection = rejectionFor(100_000n, { voterBalance: 94_820n });

    expect(rejection).toMatchObject({
      code: "insufficient_balance",
      status: 422,
      details: { balance: "0.09482", maxCost: "0.094821" },
    });
  });

  it("accepts a wallet that holds exactly the most the votes can cost", () => {
    expect(quoteVotes(100_000n, snapshot({ voterBalance: 94_821n }), OUSD).votes).toBe(3n);
  });

  it("rejects a contest that reports a zero price", () => {
    expect(rejectionFor(100_000n, { pricePerVote: 0n, maxPricePerVote: 0n })).toMatchObject({
      code: "unsupported_contest",
    });
  });

  it("rejects a contest whose price would fall before the quote expires", () => {
    expect(rejectionFor(100_000n, { maxPricePerVote: PRICE_PER_VOTE - 1n })).toMatchObject({
      code: "unsupported_contest",
    });
  });
});
