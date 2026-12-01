import { discoveryDocument } from "../agentProof/mpp";
import { VOTE_CHAINS } from "../chains/tempo";
import { jsonResponse } from "../http/responses";
import type { RouteContext } from "../http/types";
import { VOTE_REQUEST_BODY, VOTE_SUMMARY } from "../vote/requestSchema";

export const VOTE_PATH = "/vote";

export const handleDiscovery = async ({ settings }: RouteContext): Promise<Response> => {
  const [defaultChain] = VOTE_CHAINS;
  if (!defaultChain) throw new Error("no vote chain is configured");

  return jsonResponse(
    discoveryDocument(defaultChain, settings, {
      method: "post",
      path: VOTE_PATH,
      summary: VOTE_SUMMARY,
      requestBody: VOTE_REQUEST_BODY,
    }),
    200,
  );
};
