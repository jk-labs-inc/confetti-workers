import { exports } from "cloudflare:workers";
import { Mppx, tempo } from "mppx/client";
import type { LocalAccount } from "viem";
import { afterEach, beforeEach, vi } from "vitest";
import { TEST_WORKER_ORIGIN } from "./bindings";

type FakeHandler = (request: Request) => Response | Promise<Response>;

export class FakeNetwork {
  private readonly handlers = new Map<string, FakeHandler>();

  route(origin: string, handler: FakeHandler): void {
    this.handlers.set(new URL(origin).origin, handler);
  }

  async dispatch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const request = new Request(input, init);
    const handler = this.handlers.get(new URL(request.url).origin);
    if (!handler) throw new Error(`Unexpected outbound fetch to ${request.url}`);
    return handler(request);
  }
}

export const useFakeNetwork = (setup: (network: FakeNetwork) => void): void => {
  beforeEach(() => {
    const network = new FakeNetwork();
    setup(network);
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => network.dispatch(input, init));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
};

export const captureErrorLogs = (): string[] => {
  const logs: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  });
  return logs;
};

const votePost = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: typeof body === "string" ? body : JSON.stringify(body),
});

export const callWorker = (path: string, init: RequestInit = {}): Promise<Response> =>
  exports.default.fetch(new Request(`${TEST_WORKER_ORIGIN}${path}`, init));

export const postVoteWithoutProof = (body: unknown): Promise<Response> =>
  callWorker("/vote", votePost(body));

export const postVoteAsAgent = (account: LocalAccount, body: unknown): Promise<Response> => {
  const agent = Mppx.create({
    methods: [tempo.charge({ account })],
    polyfill: false,
    fetch: (input, init) => exports.default.fetch(new Request(input, init)),
  });
  return agent.fetch(`${TEST_WORKER_ORIGIN}/vote`, votePost(body));
};
