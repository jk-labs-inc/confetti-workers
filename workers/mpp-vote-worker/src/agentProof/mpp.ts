import { generate } from "mppx/discovery";
import { Mppx, Store, tempo } from "mppx/server";
import { isAddress } from "viem";
import { chainClient, voteChainWithId } from "../chains/tempo";
import type { VoteChain } from "../chains/types";
import type { Settings } from "../config/types";
import type { AgentWalletCheck, DiscoveryRoute } from "./types";

const WALLET_PROOF_AMOUNT = "0";
const WALLET_PROOF_DESCRIPTION = "Prove the wallet that will cast the vote. Nothing is charged.";
const DISCOVERY_TITLE = "Confetti vote transactions";
const DISCOVERY_VERSION = "1.0.0";

const usedProofs = Store.memory();

const walletProofGate = (voteChain: VoteChain, settings: Settings) => {
  const mppx = Mppx.create({
    methods: [
      tempo.charge({
        currencies: [voteChain.voteToken.address],
        recipient: settings.mppRecipient,
        store: usedProofs,
        getClient: ({ chainId }) => {
          const requestedChain = chainId === undefined ? voteChain : voteChainWithId(chainId);
          if (!requestedChain) throw new Error(`chain ${chainId} is not supported`);
          return chainClient(requestedChain, settings);
        },
      }),
    ],
    secretKey: settings.mppSecretKey,
  });

  const requireProof = mppx.charge({
    amount: WALLET_PROOF_AMOUNT,
    chainId: voteChain.chain.id,
    description: WALLET_PROOF_DESCRIPTION,
  });

  return { mppx, requireProof };
};

export const checkAgentWallet = async (
  request: Request,
  voteChain: VoteChain,
  settings: Settings,
): Promise<AgentWalletCheck> => {
  const { mppx, requireProof } = walletProofGate(voteChain, settings);

  let provenWallet: string | undefined;
  mppx.onPaymentSuccess(({ payer }) => {
    provenWallet = payer;
  });

  const result = await requireProof(request);

  if (result.status === 402) return { verified: false, challenge: result.challenge };
  if (!provenWallet || !isAddress(provenWallet))
    throw new Error("the wallet proof was accepted without a wallet address");

  return {
    verified: true,
    wallet: provenWallet,
    withReceipt: (response) => result.withReceipt(response),
  };
};

export const discoveryDocument = (
  voteChain: VoteChain,
  settings: Settings,
  route: DiscoveryRoute,
): Record<string, unknown> => {
  const { mppx, requireProof } = walletProofGate(voteChain, settings);

  return generate(mppx, {
    info: { title: DISCOVERY_TITLE, version: DISCOVERY_VERSION },
    routes: [{ ...route, handler: requireProof }],
  });
};
