import {
  decodeFunctionData,
  encodeFunctionResult,
  erc20Abi,
  isAddressEqual,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { CONTEST_ABI } from "../../src/contest/abi";

const ACTIVE_STATE = 1;
const SECONDS_PER_PRICE_STEP = 60n;
const LATEST_BLOCK_NUMBER = 47_000_000n;
const LATEST_BLOCK_HASH: Hex = "0x1111111111111111111111111111111111111111111111111111111111111111";
const PARENT_BLOCK_HASH: Hex = "0x2222222222222222222222222222222222222222222222222222222222222222";

export const LATEST_BLOCK_TIMESTAMP = 1_796_223_000n;
const EXECUTION_REVERTED_CODE = 3;
const METHOD_NOT_FOUND_CODE = -32601;
const FILLED_GAS = 2_900_000n;
const FILLED_MAX_FEE_PER_GAS = 1_200_000_000n;
const FILLED_MAX_PRIORITY_FEE_PER_GAS = 1n;

interface JsonRpcRequest {
  id: number;
  method: string;
  params?: unknown[];
}

type RpcAnswer = { result: unknown } | { error: { code: number; message: string; data?: Hex } };

interface CallBlockOverrides {
  time?: Hex;
}

interface CallRequest {
  from?: Address;
  to?: Address;
  data?: Hex;
  input?: Hex;
}

export interface FilledCall {
  to: Address;
  input?: Hex;
  data?: Hex;
  value?: Hex;
}

export interface FillRequest {
  from: Address;
  calls: FilledCall[];
  nonceKey?: Hex;
}

export interface FakeContest {
  state: number;
  voteCurrency: Address;
  pricePerVote: bigint;
  priceRisePerMinute: bigint;
  deadline: bigint;
  proposals: Map<bigint, { deleted: boolean }>;
}

const reverted = (): RpcAnswer => ({
  error: { code: EXECUTION_REVERTED_CODE, message: "execution reverted", data: "0xa6f7b853" },
});

const priceAt = (contest: FakeContest, time: bigint): bigint | null => {
  if (contest.state !== ACTIVE_STATE || time > contest.deadline) return null;
  const stepsAhead = (time - LATEST_BLOCK_TIMESTAMP) / SECONDS_PER_PRICE_STEP;
  return contest.pricePerVote + contest.priceRisePerMinute * stepsAhead;
};

const latestBlock = () => ({
  number: toHex(LATEST_BLOCK_NUMBER),
  hash: LATEST_BLOCK_HASH,
  parentHash: PARENT_BLOCK_HASH,
  timestamp: toHex(LATEST_BLOCK_TIMESTAMP),
  transactions: [],
});

export class FakeTempoChain {
  readonly fillRequests: FillRequest[] = [];
  readonly unknownMethods: string[] = [];
  readonly priceReadTimes: (bigint | undefined)[] = [];
  isUnavailable = false;
  doesFillRevert = false;
  private readonly contests = new Map<string, FakeContest>();
  private readonly balances = new Map<string, bigint>();
  private readonly nonces = new Map<string, number>();

  constructor(
    readonly chainId: number,
    readonly voteToken: Address,
  ) {}

  addContest(address: Address, contest: FakeContest): void {
    this.contests.set(address.toLowerCase(), contest);
  }

  fund(address: Address, units: bigint): void {
    this.balances.set(address.toLowerCase(), units);
  }

  setNonce(address: Address, nonce: number): void {
    this.nonces.set(address.toLowerCase(), nonce);
  }

  handle = async (request: Request): Promise<Response> => {
    if (this.isUnavailable) return new Response("bad gateway", { status: 502 });

    const body = (await request.json()) as JsonRpcRequest | JsonRpcRequest[];
    const reply = (rpc: JsonRpcRequest) => ({ jsonrpc: "2.0", id: rpc.id, ...this.answer(rpc) });
    return Response.json(Array.isArray(body) ? body.map(reply) : reply(body));
  };

  private answer(rpc: JsonRpcRequest): RpcAnswer {
    const [firstParam, , , fourthParam] = rpc.params ?? [];
    if (rpc.method === "eth_chainId") return { result: toHex(this.chainId) };
    if (rpc.method === "eth_getBlockByNumber") return { result: latestBlock() };
    if (rpc.method === "eth_call")
      return this.call(firstParam as CallRequest, fourthParam as CallBlockOverrides | undefined);
    if (rpc.method === "eth_fillTransaction") return this.fill(firstParam as FillRequest);

    this.unknownMethods.push(rpc.method);
    return { error: { code: METHOD_NOT_FOUND_CODE, message: `${rpc.method} is not faked` } };
  }

  private call({ to, data, input }: CallRequest, blockOverrides?: CallBlockOverrides): RpcAnswer {
    const callData = data ?? input;
    if (!to || !callData) return { result: "0x" };
    if (isAddressEqual(to, this.voteToken)) return this.tokenCall(callData);

    const contest = this.contests.get(to.toLowerCase());
    const time = blockOverrides?.time === undefined ? undefined : BigInt(blockOverrides.time);
    return contest ? this.contestCall(contest, callData, time) : { result: "0x" };
  }

  private tokenCall(callData: Hex): RpcAnswer {
    const { functionName, args } = decodeFunctionData({ abi: erc20Abi, data: callData });
    if (functionName !== "balanceOf") return reverted();

    const balance = this.balances.get(args[0].toLowerCase()) ?? 0n;
    return { result: encodeFunctionResult({ abi: erc20Abi, functionName, result: balance }) };
  }

  private contestCall(contest: FakeContest, callData: Hex, time: bigint | undefined): RpcAnswer {
    const { functionName, args } = decodeFunctionData({ abi: CONTEST_ABI, data: callData });
    const encoded = (result: Hex): RpcAnswer => ({ result });

    switch (functionName) {
      case "state":
        return encoded(encodeFunctionResult({ abi: CONTEST_ABI, functionName, result: contest.state }));
      case "voteCurrency":
        return encoded(
          encodeFunctionResult({ abi: CONTEST_ABI, functionName, result: contest.voteCurrency }),
        );
      case "currentPricePerVote": {
        this.priceReadTimes.push(time);
        const price = priceAt(contest, time ?? LATEST_BLOCK_TIMESTAMP);
        return price === null
          ? reverted()
          : encoded(encodeFunctionResult({ abi: CONTEST_ABI, functionName, result: price }));
      }
      case "contestDeadline":
        return encoded(encodeFunctionResult({ abi: CONTEST_ABI, functionName, result: contest.deadline }));
      case "getProposal": {
        const proposal = contest.proposals.get(args[0]);
        return encoded(
          encodeFunctionResult({
            abi: CONTEST_ABI,
            functionName,
            result: {
              author: "0x0000000000000000000000000000000000000001",
              exists: proposal !== undefined,
              description: proposal ? "an entry" : "",
            },
          }),
        );
      }
      case "proposalIsDeleted":
        return encoded(
          encodeFunctionResult({
            abi: CONTEST_ABI,
            functionName,
            result: contest.proposals.get(args[0])?.deleted ?? false,
          }),
        );
      default:
        return reverted();
    }
  }

  private fill(request: FillRequest): RpcAnswer {
    this.fillRequests.push(request);
    if (this.doesFillRevert) return reverted();

    return {
      result: {
        raw: "0x",
        tx: {
          ...request,
          type: "0x76",
          chainId: toHex(this.chainId),
          nonce: toHex(this.nonces.get(request.from.toLowerCase()) ?? 0),
          nonceKey: request.nonceKey ?? "0x0",
          gas: toHex(FILLED_GAS),
          maxFeePerGas: toHex(FILLED_MAX_FEE_PER_GAS),
          maxPriorityFeePerGas: toHex(FILLED_MAX_PRIORITY_FEE_PER_GAS),
          accessList: [],
        },
      },
    };
  }
}
