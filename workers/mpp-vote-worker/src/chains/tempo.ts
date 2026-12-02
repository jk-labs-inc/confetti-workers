import { createPublicClient, http } from "viem";
import { tempo, tempoModerato } from "viem/chains";
import type { Settings } from "../config/types";
import type { TempoChain, TempoClient, VoteChain, VoteToken } from "./types";

export const OUSD: VoteToken = {
  address: "0x20c0000000000000000000006a37da5c996874be",
  symbol: "OUSD",
  decimals: 6,
};

export const VOTE_CHAINS: readonly VoteChain[] = [
  { name: "tempo", chain: tempo, voteToken: OUSD },
  { name: "tempoTestnet", chain: tempoModerato, voteToken: OUSD },
];

export const voteChainNamed = (name: string): VoteChain | undefined =>
  VOTE_CHAINS.find((voteChain) => voteChain.name.toLowerCase() === name.toLowerCase());

export const voteChainWithId = (chainId: number): VoteChain | undefined =>
  VOTE_CHAINS.find((voteChain) => voteChain.chain.id === chainId);

export const chainClient = (voteChain: VoteChain, settings: Settings): TempoClient =>
  createPublicClient<ReturnType<typeof http>, TempoChain>({
    chain: voteChain.chain,
    transport: http(settings.rpcUrls[voteChain.name], { batch: true }),
  });
