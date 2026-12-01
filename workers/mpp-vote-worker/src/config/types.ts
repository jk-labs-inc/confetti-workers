import type { Address } from "viem";
import type { VoteChainName } from "../chains/types";

export interface Settings {
  rpcUrls: Record<VoteChainName, string>;
  mppSecretKey: string;
  mppRecipient: Address;
}
