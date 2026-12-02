import { decodeFunctionData, erc20Abi, parseEther, type Address } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { tempoModerato } from "viem/chains";
import { Transaction } from "viem/tempo";
import { beforeEach, describe, expect, it } from "vitest";
import { OUSD } from "../../src/chains/tempo";
import { CONTEST_ABI } from "../../src/contest/abi";
import type { UnsignedVoteTransaction } from "../../src/vote/types";
import { FakeTempoChain, LATEST_BLOCK_TIMESTAMP, type FakeContest } from "../fakes/tempoChain";
import {
  TEST_MPP_RECIPIENT,
  TEST_TEMPO_RPC_URL,
  TEST_TEMPO_TESTNET_RPC_URL,
} from "../support/bindings";
import {
  callWorker,
  captureErrorLogs,
  postVoteAsAgent,
  postVoteWithoutProof,
  useFakeNetwork,
} from "../support/harness";

const CONTEST: Address = "0x9763954880f7dA64979523758c49Cff9041e213a";
const ENTRY_ID = 74978902165803850372130916465043531233665377159003974457544112979550875494845n;
const DELETED_ENTRY_ID = 7n;
const PRICE_PER_VOTE = 31_572n;
const PRICE_RISE_PER_MINUTE = 7n;
const QUOTE_HOLD_SECONDS = 300n;
const SECONDS_IN_WEEK = 604_800n;
const ACTIVE = 1;
const QUEUED = 3;

const agent = privateKeyToAccount(generatePrivateKey());

const openContest = (overrides: Partial<FakeContest> = {}): FakeContest => ({
  state: ACTIVE,
  voteCurrency: OUSD.address,
  pricePerVote: PRICE_PER_VOTE,
  priceRisePerMinute: PRICE_RISE_PER_MINUTE,
  deadline: LATEST_BLOCK_TIMESTAMP + SECONDS_IN_WEEK,
  proposals: new Map([
    [ENTRY_ID, { deleted: false }],
    [DELETED_ENTRY_ID, { deleted: true }],
  ]),
  ...overrides,
});

const isoTime = (unixSeconds: bigint): string => new Date(Number(unixSeconds) * 1000).toISOString();

const voteBody = (overrides: Record<string, unknown> = {}) => ({
  chain: "tempoTestnet",
  contestAddress: CONTEST,
  proposalId: ENTRY_ID.toString(),
  payment: "0.10",
  ...overrides,
});

let testnet: FakeTempoChain;
useFakeNetwork((network) => {
  testnet = new FakeTempoChain(tempoModerato.id, OUSD.address);
  network.route(TEST_TEMPO_TESTNET_RPC_URL, testnet.handle);
  network.route(TEST_TEMPO_RPC_URL, () => new Response("mainnet is not expected", { status: 500 }));
});

beforeEach(() => {
  testnet.addContest(CONTEST, openContest());
  testnet.fund(agent.address, 5_000_000n);
  testnet.setNonce(agent.address, 12);
});

describe("POST /vote without a wallet proof", () => {
  it("answers 402 with one zero-amount Tempo challenge on the requested chain", async () => {
    const response = await postVoteWithoutProof(voteBody());

    expect(response.status).toBe(402);
    const challenge = response.headers.get("WWW-Authenticate") ?? "";
    expect(challenge.match(/Payment id=/g)).toHaveLength(1);
    expect(challenge).toContain('method="tempo"');
    expect(challenge).toContain('intent="charge"');

    const request = /request="([^"]+)"/.exec(challenge)?.[1] ?? "";
    expect(JSON.parse(atob(request.replace(/-/g, "+").replace(/_/g, "/")))).toEqual({
      amount: "0",
      currency: OUSD.address,
      methodDetails: { chainId: tempoModerato.id },
      recipient: TEST_MPP_RECIPIENT,
    });
  });

  it("rejects a malformed body before asking for a proof", async () => {
    const response = await postVoteWithoutProof(voteBody({ chain: "polygon" }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_request" });
  });

  it("rejects a body that is not JSON", async () => {
    const response = await postVoteWithoutProof("not json");

    expect(response.status).toBe(400);
  });

  it("does not touch the chain until the wallet is proven", async () => {
    testnet.isUnavailable = true;

    const response = await postVoteWithoutProof(voteBody());

    expect(response.status).toBe(402);
  });
});

describe("POST /vote with a wallet proof", () => {
  it("returns an unsigned approve, vote and approval-reset transaction for the proven wallet", async () => {
    const response = await postVoteAsAgent(agent, voteBody());

    expect(response.status).toBe(200);
    expect(response.headers.get("Payment-Receipt")).not.toBeNull();

    const body = (await response.json()) as {
      unsignedTransaction: `0x76${string}`;
      transaction: UnsignedVoteTransaction;
    };
    expect(body).toMatchObject({
      chain: "tempoTestnet",
      chainId: tempoModerato.id,
      contestAddress: CONTEST,
      proposalId: ENTRY_ID.toString(),
      voter: agent.address,
      votes: "3",
      currency: "OUSD",
      pricePerVote: "0.031572",
      cost: "0.094716",
      maxCost: "0.094821",
      validUntil: isoTime(LATEST_BLOCK_TIMESTAMP + QUOTE_HOLD_SECONDS),
    });

    expect(body.transaction.calls).toHaveLength(3);
    const [approveCall, voteCall, resetCall] = body.transaction.calls;
    expect(body.transaction).toMatchObject({
      type: "0x76",
      chainId: tempoModerato.id,
      from: agent.address,
      nonce: 12,
      nonceKey: "0",
    });
    expect(approveCall?.to).toBe(OUSD.address);
    expect(decodeFunctionData({ abi: erc20Abi, data: approveCall!.data })).toEqual({
      functionName: "approve",
      args: [CONTEST, 94_821n],
    });
    expect(voteCall?.to).toBe(CONTEST);
    expect(decodeFunctionData({ abi: CONTEST_ABI, data: voteCall!.data })).toEqual({
      functionName: "castVote",
      args: [ENTRY_ID, parseEther("3")],
    });
    expect(resetCall?.to).toBe(OUSD.address);
    expect(decodeFunctionData({ abi: erc20Abi, data: resetCall!.data })).toEqual({
      functionName: "approve",
      args: [CONTEST, 0n],
    });
  });

  it("reads the vote price now and at the end of the hold window", async () => {
    await postVoteAsAgent(agent, voteBody());

    expect(testnet.priceReadTimes).toEqual([undefined, LATEST_BLOCK_TIMESTAMP + QUOTE_HOLD_SECONDS]);
  });

  it("buys fewer votes when the price would rise past the payment before the quote expires", async () => {
    const response = await postVoteAsAgent(agent, voteBody({ payment: "0.094716" }));

    expect(await response.json()).toMatchObject({ votes: "2", cost: "0.063144", maxCost: "0.063214" });
  });

  it("holds the price only until the contest deadline", async () => {
    const deadline = LATEST_BLOCK_TIMESTAMP + 120n;
    testnet.addContest(CONTEST, openContest({ deadline }));

    const response = await postVoteAsAgent(agent, voteBody());

    expect(testnet.priceReadTimes).toContain(deadline);
    expect(await response.json()).toMatchObject({
      votes: "3",
      maxCost: "0.094758",
      validUntil: isoTime(deadline),
    });
  });

  it("serializes the same transaction it describes, ready to sign", async () => {
    const response = await postVoteAsAgent(agent, voteBody());
    const body = (await response.json()) as {
      unsignedTransaction: `0x76${string}`;
      transaction: UnsignedVoteTransaction;
    };

    const decoded = Transaction.deserialize(body.unsignedTransaction);

    expect(decoded.signature).toBeUndefined();
    expect(decoded).toMatchObject({
      type: "tempo",
      chainId: tempoModerato.id,
      nonce: body.transaction.nonce,
      gas: BigInt(body.transaction.gas),
      maxFeePerGas: BigInt(body.transaction.maxFeePerGas),
      maxPriorityFeePerGas: BigInt(body.transaction.maxPriorityFeePerGas),
    });
    const comparable = (calls: readonly { to?: string | undefined; data?: string | undefined }[]) =>
      calls.map(({ to, data }) => ({ to: to?.toLowerCase(), data }));
    expect(comparable(decoded.calls)).toEqual(comparable(body.transaction.calls));

    const signed = await agent.signTransaction(decoded, { serializer: Transaction.serialize });
    expect(Transaction.deserialize(signed as `0x76${string}`).signature).toBeDefined();
  });

  it("asks the chain to fill the transaction for the proven wallet", async () => {
    await postVoteAsAgent(agent, voteBody());

    expect(testnet.fillRequests).toHaveLength(1);
    expect(testnet.fillRequests[0]?.from.toLowerCase()).toBe(agent.address.toLowerCase());
    expect(testnet.fillRequests[0]?.calls).toHaveLength(3);
  });

  it("reports that voting is not open, with the contest state", async () => {
    testnet.addContest(CONTEST, openContest({ state: QUEUED }));

    const response = await postVoteAsAgent(agent, voteBody());

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "voting_not_open", contestState: "queued" });
  });

  it("rejects an entry the contest does not have", async () => {
    const response = await postVoteAsAgent(agent, voteBody({ proposalId: "123" }));

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: "proposal_not_found" });
  });

  it("rejects a deleted entry", async () => {
    const response = await postVoteAsAgent(agent, voteBody({ proposalId: DELETED_ENTRY_ID.toString() }));

    expect(response.status).toBe(404);
  });

  it("rejects an address that is not a contest", async () => {
    const response = await postVoteAsAgent(
      agent,
      voteBody({ contestAddress: "0x000000000000000000000000000000000000dEaD" }),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: "unsupported_contest" });
  });

  it("rejects a contest that takes votes in another currency", async () => {
    testnet.addContest(
      CONTEST,
      openContest({ voteCurrency: "0x20C0000000000000000000000000000000000001" }),
    );

    const response = await postVoteAsAgent(agent, voteBody());

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: "unsupported_contest" });
  });

  it("rejects a payment below the price of one vote and reports the prices", async () => {
    const response = await postVoteAsAgent(agent, voteBody({ payment: "0.03" }));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: "payment_below_vote_price",
      pricePerVote: "0.031572",
      maxPricePerVote: "0.031607",
    });
  });

  it("rejects a wallet that cannot cover the votes", async () => {
    testnet.fund(agent.address, 50_000n);

    const response = await postVoteAsAgent(agent, voteBody());

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: "insufficient_balance",
      balance: "0.05",
      maxCost: "0.094821",
    });
    expect(testnet.fillRequests).toHaveLength(0);
  });

  it("reports a vote the chain says would revert", async () => {
    testnet.doesFillRevert = true;

    const response = await postVoteAsAgent(agent, voteBody());

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "vote_would_revert" });
  });

  it("never asks the fake chain for a method it does not serve", async () => {
    await postVoteAsAgent(agent, voteBody());

    expect(testnet.unknownMethods).toEqual([]);
  });
});

describe("routing", () => {
  it("answers 404 for other paths and methods", async () => {
    captureErrorLogs();

    expect((await callWorker("/")).status).toBe(404);
    expect((await callWorker("/vote")).status).toBe(404);
  });
});
