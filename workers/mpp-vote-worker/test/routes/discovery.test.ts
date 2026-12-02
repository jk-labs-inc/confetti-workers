import { describe, expect, it } from "vitest";
import { OUSD } from "../../src/chains/tempo";
import { TEST_MPP_RECIPIENT } from "../support/bindings";
import { callWorker } from "../support/harness";

interface DiscoveryDocument {
  openapi: string;
  paths: Record<string, Record<string, Record<string, unknown>>>;
}

describe("GET /openapi.json", () => {
  it("advertises the vote endpoint as a zero-amount Tempo charge", async () => {
    const response = await callWorker("/openapi.json");

    expect(response.status).toBe(200);
    const document = (await response.json()) as DiscoveryDocument;
    expect(document.openapi).toBe("3.1.0");
    expect(document.paths["/vote"]?.post?.["x-payment-info"]).toEqual({
      offers: [
        expect.objectContaining({
          amount: "0",
          currency: OUSD.address,
          intent: "charge",
          method: "tempo",
          recipient: TEST_MPP_RECIPIENT,
        }),
      ],
    });
  });

  it("documents the request body and the 402 response", async () => {
    const document = (await (await callWorker("/openapi.json")).json()) as DiscoveryDocument;
    const operation = document.paths["/vote"]?.post;

    expect(operation?.responses).toHaveProperty("402");
    expect(operation?.requestBody).toMatchObject({
      required: true,
      content: {
        "application/json": {
          schema: { required: ["chain", "contestAddress", "proposalId", "payment"] },
        },
      },
    });
  });
});
