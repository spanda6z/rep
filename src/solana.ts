import { config } from "./config.js";
import { isSolanaAddress } from "./base58.js";
type RpcEnvelope<T> = { result?: T; error?: { code: number; message: string } };
async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(config.SOLANA_RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: "rep-bot", method, params }), signal: controller.signal });
    if (!response.ok) throw new Error("Solana RPC HTTP " + response.status);
    const body = await response.json() as RpcEnvelope<T>;
    if (body.error) throw new Error(body.error.message);
    if (body.result === undefined) throw new Error("Solana RPC returned no result");
    return body.result;
  } finally { clearTimeout(timeout); }
}
type BalanceResult = { value: number };
export async function getChainStatus() {
  if (!isSolanaAddress(config.REP_MINT)) throw new Error("REP_MINT is not a valid 32-byte Solana address");
  if (!isSolanaAddress(config.TREASURY_WALLET)) throw new Error("TREASURY_WALLET is not a valid 32-byte Solana address");
  const [slot, mintAccount, treasuryBalance, supply] = await Promise.all([
    rpc<number>("getSlot", [{ commitment: "confirmed" }]),
    rpc<{ value: { owner: string; executable: boolean; data: [string, string] } | null }>("getAccountInfo", [config.REP_MINT, { encoding: "base64", commitment: "confirmed" }]),
    rpc<BalanceResult>("getBalance", [config.TREASURY_WALLET, { commitment: "confirmed" }]),
    rpc<{ value: { amount: string; decimals: number; uiAmountString: string } }>("getTokenSupply", [config.REP_MINT, { commitment: "confirmed" }])
  ]);
  return { slot, mintExists: mintAccount.value !== null, mintOwner: mintAccount.value?.owner ?? null, mintExecutable: mintAccount.value?.executable ?? null, treasurySol: treasuryBalance.value / 1_000_000_000, supply: supply.value.uiAmountString, decimals: supply.value.decimals, supplyRaw: supply.value.amount };
}
export async function getTreasuryBalance() {
  if (!isSolanaAddress(config.TREASURY_WALLET)) throw new Error("Invalid treasury public key");
  const balance = await rpc<BalanceResult>("getBalance", [config.TREASURY_WALLET, { commitment: "confirmed" }]);
  return balance.value / 1_000_000_000;
}
export type VerifiedSolTransfer = { signature: string; source: string; destination: string; lamports: number; slot: number; blockTime: number | null };
type ParsedInstruction = { program?: string; parsed?: { type?: string; info?: { source?: string; destination?: string; lamports?: number } } };
export async function verifyTreasurySolTransfer(signature: string, expectedLamports: number): Promise<VerifiedSolTransfer> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) throw new Error("That does not look like a valid Solana transaction signature.");
  const tx = await rpc<{
    slot: number; blockTime: number | null; meta: { err: unknown; innerInstructions?: Array<{ instructions: ParsedInstruction[] }> } | null;
    transaction: { message: { accountKeys: Array<string | { pubkey: string; signer?: boolean }>; instructions: ParsedInstruction[] } };
  } | null>("getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
  if (!tx) throw new Error("Transaction not found at finalized commitment yet. Wait for finalization, then submit the signature again.");
  if (!tx.meta || tx.meta.err !== null) throw new Error("Transaction failed on-chain or has no execution metadata.");
  const instructions = [...tx.transaction.message.instructions, ...(tx.meta.innerInstructions ?? []).flatMap(group => group.instructions)];
  const incoming = instructions.filter(ix => ix.program === "system" && ix.parsed?.type === "transfer" && ix.parsed.info?.destination === config.TREASURY_WALLET);
  if (incoming.length !== 1) throw new Error("Expected exactly one native SOL transfer to the configured REP treasury in this transaction.");
  const transfer = incoming[0]!.parsed!.info!;
  if (transfer.lamports !== expectedLamports) throw new Error("Wrong amount. Expected " + (expectedLamports / 1e9).toFixed(9) + " SOL; transaction sent " + ((transfer.lamports ?? 0) / 1e9).toFixed(9) + " SOL.");
  const source = transfer.source;
  if (!source) throw new Error("Could not identify the transfer sender.");
  const signers = tx.transaction.message.accountKeys.filter(key => typeof key === "string" || key.signer).map(key => typeof key === "string" ? key : key.pubkey);
  if (!signers.includes(source)) throw new Error("The transfer source is not a signer of this transaction.");
  return { signature, source, destination: config.TREASURY_WALLET, lamports: transfer.lamports!, slot: tx.slot, blockTime: tx.blockTime };
}
