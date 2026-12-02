import { getAddress, isAddress, type Address } from "viem";
import type { Settings } from "./types";

const MIN_MPP_SECRET_KEY_BYTES = 32;

const requiredText = (name: string, value: unknown): string => {
  if (typeof value !== "string" || value.trim().length === 0) throw new Error(`${name} is not set`);
  return value.trim();
};

const requiredHttpsUrl = (name: string, value: unknown): string => {
  const text = requiredText(name, value);
  if (!URL.canParse(text) || new URL(text).protocol !== "https:")
    throw new Error(`${name} must be an https URL`);
  return text;
};

const requiredSecretKey = (name: string, value: unknown): string => {
  const text = requiredText(name, value);
  if (new TextEncoder().encode(text).length < MIN_MPP_SECRET_KEY_BYTES)
    throw new Error(`${name} must be at least ${MIN_MPP_SECRET_KEY_BYTES} bytes`);
  return text;
};

const requiredAddress = (name: string, value: unknown): Address => {
  const text = requiredText(name, value);
  if (!isAddress(text, { strict: false })) throw new Error(`${name} must be a 0x address`);
  return getAddress(text);
};

export const readSettings = (env: Env): Settings => ({
  rpcUrls: {
    tempo: requiredHttpsUrl("TEMPO_RPC_URL", env.TEMPO_RPC_URL),
    tempoTestnet: requiredHttpsUrl("TEMPO_TESTNET_RPC_URL", env.TEMPO_TESTNET_RPC_URL),
  },
  mppSecretKey: requiredSecretKey("MPP_SECRET_KEY", env.MPP_SECRET_KEY),
  mppRecipient: requiredAddress("MPP_RECIPIENT_ADDRESS", env.MPP_RECIPIENT_ADDRESS),
});
