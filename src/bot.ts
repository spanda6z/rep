import { Bot, Context } from "grammy";
import { config } from "./config.js";
import { getChainStatus, getTreasuryBalance } from "./solana.js";
import { formatPairs, getRepPairs } from "./market.js";

function isAdmin(ctx: Context): boolean {
  const id = ctx.chat?.id;
  return id !== undefined && config.ADMIN_CHAT_IDS.has(String(id));
}

function adminOnly(ctx: Context): boolean {
  if (isAdmin(ctx)) return true;
  void ctx.reply("⛔ This bot is restricted to authorized administrators.");
  return false;
}

export function createBot() {
  const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

  bot.command(["start", "help"], async ctx => {
    if (!adminOnly(ctx)) return;
    await ctx.reply(
      "REP AMM BOT — Solana mainnet\n\n" +
      "/status — chain, REP mint, supply and treasury status\n" +
      "/market — REP market/pool discovery\n" +
      "/treasury — treasury SOL balance\n\n" +
      "Trading execution is disabled. This bot monitors and reports only."
    );
  });

  bot.command("status", async ctx => {
    if (!adminOnly(ctx)) return;
    await ctx.reply("Checking Solana mainnet…");
    try {
      const s = await getChainStatus();
      await ctx.reply(
        "REP SYSTEM STATUS\n" +
        `Slot: ${s.slot}\nMint account exists: ${s.mintExists ? "YES" : "NO"}\n` +
        `Mint owner: ${s.mintOwner ?? "n/a"}\nDecimals: ${s.decimals}\nSupply: ${s.supply}\n` +
        `Treasury SOL: ${s.treasurySol.toFixed(6)}\nExecution: DISABLED`
      );
    } catch (error) {
      await ctx.reply(`Status check failed: ${error instanceof Error ? error.message : "unknown error"}`);
    }
  });

  bot.command("market", async ctx => {
    if (!adminOnly(ctx)) return;
    try {
      const pairs = await getRepPairs();
      await ctx.reply(formatPairs(pairs), { disable_web_page_preview: true });
    } catch (error) {
      await ctx.reply(`Market lookup failed: ${error instanceof Error ? error.message : "unknown error"}`);
    }
  });

  bot.command("treasury", async ctx => {
    if (!adminOnly(ctx)) return;
    try {
      const sol = await getTreasuryBalance();
      await ctx.reply(
        `REP TREASURY\nAddress: ${config.TREASURY_WALLET}\nSOL: ${sol.toFixed(6)}\n` +
        `Explorer: https://solscan.io/account/${config.TREASURY_WALLET}`
      , { disable_web_page_preview: true });
    } catch (error) {
      await ctx.reply(`Treasury lookup failed: ${error instanceof Error ? error.message : "unknown error"}`);
    }
  });

  bot.catch(error => {
    console.error("Telegram bot error:", error.message);
  });

  return bot;
}
