import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.string().default("production"),
  TELEGRAM_BOT_TOKEN: z.string().min(1, "TELEGRAM_BOT_TOKEN is required"),
  ADMIN_CHAT_IDS: z.string().min(1, "Set ADMIN_CHAT_IDS to one or more Telegram chat IDs"),
  SOLANA_RPC_URL: z.string().url().default("https://api.mainnet.solana.com"),
  REP_MINT: z.string().default("Px42FCTjGgJAYhhPVMHXJRGCsSxQz1FGfta3jZapump"),
  TREASURY_WALLET: z.string().default("CGHBoQsqnYxCTofFazSNwyoyoMyYZ2hPkGrHRRVggSH7"),
  DEXSCREENER_BASE_URL: z.string().url().default("https://api.dexscreener.com"),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(10000)
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error("Invalid configuration: " + parsed.error.issues.map(i => i.message).join("; "));
}

const admins = parsed.data.ADMIN_CHAT_IDS.split(",").map(v => v.trim()).filter(Boolean);
if (!admins.length || admins.some(v => !/^-?\d+$/.test(v))) {
  throw new Error("ADMIN_CHAT_IDS must be comma-separated numeric Telegram chat IDs");
}

export const config = {
  ...parsed.data,
  ADMIN_CHAT_IDS: new Set(admins),
  EXECUTION_ENABLED: false as const
};
