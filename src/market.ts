import { config } from "./config.js";

type Pair = {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { address?: string; name?: string; symbol?: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  volume?: { h24?: number };
  priceChange?: { h24?: number };
  fdv?: number;
  marketCap?: number;
};

export async function getRepPairs(): Promise<Pair[]> {
  const url = new URL(`/token-pairs/v1/solana/${config.REP_MINT}`, config.DEXSCREENER_BASE_URL);
  const response = await fetch(url, { signal: AbortSignal.timeout(config.REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`DexScreener HTTP ${response.status}`);
  const pairs = await response.json() as Pair[];
  return (Array.isArray(pairs) ? pairs : [])
    .filter(p => p.chainId === "solana" &&
      (p.baseToken?.address === config.REP_MINT || p.quoteToken?.address === config.REP_MINT))
    .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
}

export function formatPairs(pairs: Pair[]): string {
  if (!pairs.length) return "No REP/Solana pairs were returned by DexScreener. This does not prove that no pool exists.";
  return pairs.slice(0, 5).map((p, i) => {
    const repIsBase = p.baseToken?.address === config.REP_MINT;
    const counter = repIsBase ? p.quoteToken?.symbol : p.baseToken?.symbol;
    const lines = [
      `${i + 1}. ${p.dexId ?? "Unknown DEX"} — REP/${counter ?? "?"}`,
      `Pool: ${p.pairAddress ?? "n/a"}`,
      `REP price: ${repIsBase && p.priceUsd ? "$" + Number(p.priceUsd).toPrecision(6) : "n/a (REP is quote token or price unavailable)"}`,
      `Liquidity: ${p.liquidity?.usd != null ? "$" + Math.round(p.liquidity.usd).toLocaleString("en-US") : "n/a"}`,
      `24h volume: ${p.volume?.h24 != null ? "$" + Math.round(p.volume.h24).toLocaleString("en-US") : "n/a"}`,
      `24h change: ${p.priceChange?.h24 != null ? p.priceChange.h24.toFixed(2) + "%" : "n/a"}`,
      p.url ? p.url : ""
    ];
    return lines.filter(Boolean).join("\n");
  }).join("\n\n");
}
