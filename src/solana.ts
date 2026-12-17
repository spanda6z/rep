import { config } from "./config.js";
import { isSolanaAddress } from "./base58.js";

type RpcEnvelope<T> = { result?: T; error?: { code: number; message: string } };

async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(config.SOLANA_RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "rep-bot", method, params }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Solana RPC HTTP ${response.status}`);
    const body = await response.json() as RpcEnvelope<T>;
    if (body.error) throw new Error(body.error.message);
    if (body.result === undefined) throw new Error("Solana RPC returned no result");
    return body.result;
  } finally {
    clearTimeout(timeout);
  }
}

type BalanceResult = { value: number };

export async function getChainStatus() {
  if (!isSolanaAddress(config.REP_MINT)) throw new Error("REP_MINT is not a valid 32-byte Solana address");
  if (!isSolanaAddress(config.TREASURY_WALLET)) throw new Error("TREASURY_WALLET is not a valid 32-byte Solana address");

  const [slot, mintAccount, treasuryBalance, supply] = await Promise.all([
    rpc<number>("getSlot", [{ commitment: "confirmed" }]),
    rpc<{ value: { owner: string; executable: boolean; data: [string, string] } | null }>(
      "getAccountInfo", [config.REP_MINT, { encoding: "base64", commitment: "confirmed" }]
    ),
    rpc<BalanceResult>("getBalance", [config.TREASURY_WALLET, { commitment: "confirmed" }]),
    rpc<{ value: { amount: string; decimals: number; uiAmountString: string } }>(
      "getTokenSupply", [config.REP_MINT, { commitment: "confirmed" }]
    )
  ]);

  return {
    slot,
    mintExists: mintAccount.value !== null,
    mintOwner: mintAccount.value?.owner ?? null,
    mintExecutable: mintAccount.value?.executable ?? null,
    treasurySol: treasuryBalance.value / 1_000_000_000,
    supply: supply.value.uiAmountString,
    decimals: supply.value.decimals,
    supplyRaw: supply.value.amount
  };
}

export async function getTreasuryBalance() {
  if (!isSolanaAddress(config.TREASURY_WALLET)) throw new Error("Invalid treasury public key");
  const balance = await rpc<BalanceResult>("getBalance", [config.TREASURY_WALLET, { commitment: "confirmed" }]);
  return balance.value / 1_000_000_000;
}
