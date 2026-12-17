import { Bot, Context, InlineKeyboard } from "grammy";
import { config } from "./config.js";
import { getChainStatus, getTreasuryBalance } from "./solana.js";
import { formatPairs, getRepPairs } from "./market.js";

const REP_MINT = config.REP_MINT;
const TREASURY = config.TREASURY_WALLET;

function isAdmin(ctx: Context): boolean {
  const id = ctx.chat?.id ?? ctx.from?.id;
  return id !== undefined && config.ADMIN_CHAT_IDS.has(String(id));
}

function adminOnly(ctx: Context): boolean {
  if (isAdmin(ctx)) return true;
  void ctx.reply("⛔ This bot is restricted to authorized administrators.");
  return false;
}

function mainMenu() {
  return new InlineKeyboard()
    .text("📊 Market", "market").text("💧 AMM Pool", "pool").row()
    .text("📦 Packages", "packages").text("💰 Treasury", "treasury").row()
    .text("📋 My Jobs", "jobs").text("ℹ️ Status", "status");
}

function homeText() {
  return [
    "🦩 REP AMM BOT",
    "",
    "REP liquidity operations, directly from Telegram.",
    "",
    "REP AMM BOT is the control layer for monitoring the REP market and reviewing predefined liquidity/treasury operation packages.",
    "",
    "What you can do:",
    "",
    "📊 Monitor REP",
    "Track price, market cap, liquidity, volume and market activity.",
    "",
    "💧 Inspect the AMM pool",
    "Discover REP pools and review reported liquidity.",
    "",
    "📦 Choose an operation",
    "Review FLOOR, MOMENTUM, TRENDING or WHALE ACCUMULATION packages.",
    "",
    "💰 Fund & verify",
    "Treasury funding workflow is not enabled until package allocations and transaction verification are configured.",
    "",
    "📋 Track jobs",
    "Job tracking will appear here once on-chain funding verification is enabled.",
    "",
    "🔐 Transparent operations",
    "Execution is currently disabled; no liquidity transaction is submitted by this bot.",
    "",
    "REP",
    REP_MINT,
    "",
    "Network",
    "Solana Mainnet",
    "",
    "How it works",
    "SELECT → FUND → VERIFY → TRACK",
    "",
    "⚠️ Operations do not guarantee price, volume, holder or market-cap outcomes."
  ].join("\n");
}

async function showMarket(ctx: Context) {
  const pairs = await getRepPairs();
  await ctx.reply(formatPairs(pairs), { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } });
}

async function showPool(ctx: Context) {
  const pairs = await getRepPairs();
  if (!pairs.length) {
    await ctx.reply("💧 REP AMM POOL\n\nNo REP/Solana pool was returned by DexScreener. Pool identity and liquidity cannot yet be confirmed.", { reply_markup: mainMenu() });
    return;
  }
  const best = pairs[0]!;
  const lines = [
    "💧 REP AMM POOL",
    "",
    `DEX: ${best.dexId ?? "Unknown"}`,
    `Pool: ${best.pairAddress ?? "Not reported"}`,
    `Liquidity: ${best.liquidity?.usd != null ? "$" + Math.round(best.liquidity.usd).toLocaleString("en-US") : "n/a"}`,
    `Pair URL: ${best.url ?? "n/a"}`,
    "",
    "Pool discovery is market-data based. The AMM program and pool authority have not yet been independently verified."
  ];
  await ctx.reply(lines.join("\n"), { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } });
}

async function showTreasury(ctx: Context) {
  const sol = await getTreasuryBalance();
  await ctx.reply(
    `💰 REP TREASURY\n\nAddress:\n${TREASURY}\n\nSOL balance: ${sol.toFixed(6)} SOL\n\nExplorer: https://solscan.io/account/${TREASURY}\n\nBalance is read-only. No funds are moved by this bot.`,
    { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } }
  );
}

async function showStatus(ctx: Context) {
  const s = await getChainStatus();
  await ctx.reply([
    "ℹ️ REP AMM BOT STATUS",
    "",
    "Network: Solana Mainnet",
    `Slot: ${s.slot}`,
    `REP mint account: ${s.mintExists ? "Found" : "Not found"}`,
    `Mint owner: ${s.mintOwner ?? "n/a"}`,
    `Decimals: ${s.decimals}`,
    `Supply: ${s.supply}`,
    `Treasury SOL: ${s.treasurySol.toFixed(6)}`,
    "Market data: DexScreener",
    "Execution: DISABLED",
    "Funding verification: NOT CONFIGURED"
  ].join("\n"), { reply_markup: mainMenu() });
}

async function showPackages(ctx: Context) {
  const keyboard = new InlineKeyboard()
    .text("🧱 FLOOR", "package:FLOOR").text("🚀 MOMENTUM", "package:MOMENTUM").row()
    .text("🔥 TRENDING", "package:TRENDING").text("🐋 WHALE ACCUMULATION", "package:WHALE ACCUMULATION").row()
    .text("⬅️ Main menu", "home");
  await ctx.reply(
    "📦 REP OPERATION PACKAGES\n\nSelect a package to inspect its profile. Allocation amounts and funding rules have not yet been configured, so funding is not available. No transfer should be sent based on this screen.",
    { reply_markup: keyboard }
  );
}

async function showPackage(ctx: Context, name: string) {
  await ctx.reply(
    `📦 ${name}\n\nPackage selected.\n\nAllocation: Not configured\nFunding destination: ${TREASURY}\nFunding verification: Not configured\nJob tracking: Not enabled\n\nThis package is a selection preview only. Do not send funds; this bot cannot yet verify or process a package.`,
    { reply_markup: new InlineKeyboard().text("📦 Back to packages", "packages").text("🏠 Main menu", "home") }
  );
}

async function showJobs(ctx: Context) {
  await ctx.reply(
    "📋 MY JOBS\n\nNo job records are available. On-chain funding verification and persistent job storage have not yet been implemented.",
    { reply_markup: mainMenu() }
  );
}

async function safeAction(ctx: Context, action: () => Promise<void>) {
  try {
    await action();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await ctx.reply(`Request failed: ${message}`, { reply_markup: mainMenu() });
  }
}

export function createBot() {
  const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

  bot.command(["start", "help"], async ctx => {
    if (!adminOnly(ctx)) return;
    await ctx.reply(homeText(), { reply_markup: mainMenu() });
  });

  bot.command("status", async ctx => {
    if (!adminOnly(ctx)) return;
    await safeAction(ctx, () => showStatus(ctx));
  });

  bot.command("market", async ctx => {
    if (!adminOnly(ctx)) return;
    await safeAction(ctx, () => showMarket(ctx));
  });

  bot.command("treasury", async ctx => {
    if (!adminOnly(ctx)) return;
    await safeAction(ctx, () => showTreasury(ctx));
  });

  bot.callbackQuery(/.*/, async ctx => {
    if (!adminOnly(ctx)) {
      await ctx.answerCallbackQuery({ text: "Not authorized" });
      return;
    }
    const data = ctx.callbackQuery.data;
    await ctx.answerCallbackQuery();
    await safeAction(ctx, async () => {
      switch (data) {
        case "home":
          await ctx.reply(homeText(), { reply_markup: mainMenu() });
          break;
        case "market": await showMarket(ctx); break;
        case "pool": await showPool(ctx); break;
        case "packages": await showPackages(ctx); break;
        case "treasury": await showTreasury(ctx); break;
        case "jobs": await showJobs(ctx); break;
        case "status": await showStatus(ctx); break;
        default:
          if (data.startsWith("package:")) await showPackage(ctx, data.slice("package:".length));
      }
    });
  });

  bot.catch(error => {
    console.error("Telegram bot error:", error.message);
  });

  return bot;
}
