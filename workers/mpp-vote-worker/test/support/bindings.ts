export const TEST_WORKER_ORIGIN = "https://vote.test";
export const TEST_TEMPO_RPC_URL = "https://rpc.tempo.test";
export const TEST_TEMPO_TESTNET_RPC_URL = "https://rpc.tempo-testnet.test";

export const TEST_MPP_RECIPIENT = "0x00000000000000000000000000000000000000A1";

export const TEST_BINDINGS: Record<string, string> = {
  TEMPO_RPC_URL: TEST_TEMPO_RPC_URL,
  TEMPO_TESTNET_RPC_URL: TEST_TEMPO_TESTNET_RPC_URL,
  MPP_RECIPIENT_ADDRESS: TEST_MPP_RECIPIENT,
  MPP_SECRET_KEY: "test-mpp-secret-key-with-at-least-32-bytes",
};
