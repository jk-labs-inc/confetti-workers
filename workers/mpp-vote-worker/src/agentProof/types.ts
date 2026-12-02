import type { Address } from "viem";

export type AgentWalletCheck =
  | { verified: false; challenge: Response }
  | { verified: true; wallet: Address; withReceipt: (response: Response) => Response };

export interface DiscoveryRoute {
  method: string;
  path: string;
  summary: string;
  requestBody: Record<string, unknown>;
}
