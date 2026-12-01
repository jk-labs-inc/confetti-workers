import type { Address, PublicClient, Transport } from "viem";
import type { tempo, tempoModerato } from "viem/chains";

export type VoteChainName = "tempo" | "tempoTestnet";

export type TempoChain = typeof tempo | typeof tempoModerato;

export type TempoClient = PublicClient<Transport, TempoChain>;

export interface VoteToken {
  address: Address;
  symbol: string;
  decimals: number;
}

export interface VoteChain {
  name: VoteChainName;
  chain: TempoChain;
  voteToken: VoteToken;
}
