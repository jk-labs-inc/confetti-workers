import { describe, expect, it } from "vitest";
import { parseVoteRequest } from "../../src/vote/request";

const CONTEST = "0x9763954880f7dA64979523758c49Cff9041e213a";
const VALID_BODY = { chain: "tempoTestnet", contestAddress: CONTEST, proposalId: "42", payment: "2.50" };

const messageFor = (body: Record<string, unknown> | null): string => {
  const parsed = parseVoteRequest(body);
  if (parsed.valid) throw new Error("expected the request to be rejected");
  return parsed.message;
};

describe("parseVoteRequest", () => {
  it("reads the chain, contest, entry and payment in vote token units", () => {
    const parsed = parseVoteRequest(VALID_BODY);

    expect(parsed).toMatchObject({
      valid: true,
      voteRequest: { contestAddress: CONTEST, proposalId: 42n, payment: 2_500_000n },
    });
    expect(parsed.valid && parsed.voteRequest.voteChain.chain.id).toBe(42431);
  });

  it("returns the contest address checksummed", () => {
    const parsed = parseVoteRequest({ ...VALID_BODY, contestAddress: CONTEST.toLowerCase() });

    expect(parsed.valid && parsed.voteRequest.contestAddress).toBe(CONTEST);
  });

  it("accepts both Tempo networks in any letter case", () => {
    const chainIdFor = (chain: string) => {
      const parsed = parseVoteRequest({ ...VALID_BODY, chain });
      return parsed.valid ? parsed.voteRequest.voteChain.chain.id : null;
    };

    expect(chainIdFor("tempo")).toBe(4217);
    expect(chainIdFor("TEMPO")).toBe(4217);
    expect(chainIdFor("tempotestnet")).toBe(42431);
  });

  it("keeps an entry id that is too large for a JSON number exact", () => {
    const proposalId = "74978902165803850372130916465043531233665377159003974457544112979550875494845";
    const parsed = parseVoteRequest({ ...VALID_BODY, proposalId });

    expect(parsed.valid && parsed.voteRequest.proposalId).toBe(BigInt(proposalId));
  });

  it("accepts a payment sent as a JSON number", () => {
    const parsed = parseVoteRequest({ ...VALID_BODY, payment: 0.5 });

    expect(parsed.valid && parsed.voteRequest.payment).toBe(500_000n);
  });

  it("rejects a body that is not a JSON object", () => {
    expect(messageFor(null)).toMatch(/JSON object/);
  });

  it.each(["polygon", "", 4217, undefined])("rejects the chain %j", (chain) => {
    expect(messageFor({ ...VALID_BODY, chain })).toMatch(/tempo, tempoTestnet/);
  });

  it.each(["0x1234", "not-an-address", 5, undefined])("rejects the contest address %j", (contestAddress) => {
    expect(messageFor({ ...VALID_BODY, contestAddress })).toMatch(/contestAddress/);
  });

  it.each([42, "-1", "1.5", "0x2a", "", `1${"0".repeat(78)}`, undefined])(
    "rejects the entry id %j",
    (proposalId) => {
      expect(messageFor({ ...VALID_BODY, proposalId })).toMatch(/proposalId/);
    },
  );

  it.each(["0", 0, "-1", "1.1234567", "1e3", "abc", "", Number.NaN, undefined])(
    "rejects the payment %j",
    (payment) => {
      expect(messageFor({ ...VALID_BODY, payment })).toMatch(/payment/);
    },
  );
});
