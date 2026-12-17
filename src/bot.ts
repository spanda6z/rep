import { Bot, Context, InlineKeyboard } from "grammy";
import { config } from "./config.js";
import { getChainStatus, getTreasuryBalance, verifyTreasurySolTransfer } from "./solana.js";
import { formatPairs, formatRepUsdPrice, getRepPairs } from "./market.js";
import { addVerifiedJob, listJobs } from "./jobs.js";

const REP_MINT = config.REP_MINT;
const TREASURY = config.TREASURY_WALLET;
const pendingFunding = new Map<number, { packageName: string; amountSol: string }>();
const PACKAGE_NAMES = ["FLOOR", "MOMENTUM", "TRENDING", "WHALE ACCUMULATION"] as const;
type PackageName = typeof PACKAGE_NAMES[number];

function isAdmin(ctx: Context): boolean {
  const id = ctx.chat?.id ?? ctx.from?.id;
  return id !== undefined && config.ADMIN_CHAT_IDS.has(String(id));
}
function adminOnly(ctx: Context): boolean {
  if (isAdmin(ctx)) return true;
  void ctx.reply("⛔ This bot is restricted to authorized administrators.");
  return false;
}

// Callback navigation edits the existing bot message instead of appending a new one.
// Slash commands and standalone messages still create a new message.
async function present(ctx: Context, text: string, options: any = {}) {
  const message = ctx.callbackQuery?.message;
  if (message && !("date" in message && "new_chat_members" in message)) {
    try {
      await ctx.api.editMessageText(message.chat.id, message.message_id, text, options);
      return;
    } catch (error) {
      const description = error instanceof Error ? error.message : String(error);
      if (description.includes("message is not modified")) return;
      throw error;
    }
  }
  await ctx.reply(text, options);
}

function mainMenu() {
  return new InlineKeyboard()
    .text("📊 Market", "market").text("💧 AMM Pool", "pool").row()
    .text("📦 Packages", "packages").text("💰 Treasury", "treasury").row()
    .text("📋 My Jobs", "jobs").text("ℹ️ Status", "status");
}
async function homeText() {
  const configured = PACKAGE_NAMES.filter(name => config.PACKAGE_AMOUNTS[name] !== null).length;
  let price = "Price unavailable";
  try { price = formatRepUsdPrice(await getRepPairs()); } catch { /* keep dashboard available if market data is down */ }
  return [
    "🦩 REP AMM BOT", "",
    "REP liquidity operations, directly from Telegram.", "",
    `💵 REP price: ${price}`,
    "📊 Monitor REP — price, market cap, liquidity, volume and market activity.",
    "💧 Inspect the AMM pool — discover REP pools and review reported liquidity.",
    "📦 Choose an operation — FLOOR, MOMENTUM, TRENDING or WHALE ACCUMULATION.",
    "💰 Fund & verify — incoming native SOL transfers are checked on Solana Mainnet.",
    "📋 Track jobs — view your verified funding receipts.",
    "🔐 Transparent operations — each accepted job stores its transaction signature and treasury receipt.",
    "",
    "REP", REP_MINT, "",
    "Network", "Solana Mainnet", "",
    "Package amounts configured", `${configured}/4`, "",
    "How it works", "SELECT → FUND → VERIFY → TRACK", "",
    "⚠️ A verified deposit is not proof that liquidity was deployed. No market outcome is guaranteed."
  ].join("\n");
}
async function showMarket(ctx: Context) {
  const pairs = await getRepPairs();
  await present(ctx, formatPairs(pairs), { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } });
}
async function showPool(ctx: Context) {
  const pairs = await getRepPairs();
  if (!pairs.length) {
    await present(ctx, "💧 REP AMM POOL\n\nNo REP/Solana pool was returned by DexScreener. Pool identity and liquidity cannot yet be confirmed.", { reply_markup: mainMenu() });
    return;
  }
  const best = pairs[0]!;
  await present(ctx, [
    "💧 REP AMM POOL", "", `DEX: ${best.dexId ?? "Unknown"}`,
    `Pool: ${best.pairAddress ?? "Not reported"}`,
    `Liquidity: ${best.liquidity?.usd != null ? "$" + Math.round(best.liquidity.usd).toLocaleString("en-US") : "n/a"}`,
    `Pair URL: ${best.url ?? "n/a"}`, "",
    "Pool discovery is market-data based. The AMM program and pool authority have not yet been independently verified."
  ].join("\n"), { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } });
}
async function showTreasury(ctx: Context) {
  const sol = await getTreasuryBalance();
  await present(ctx, `💰 REP TREASURY\n\nAddress:\n${TREASURY}\n\nSOL balance: ${sol.toFixed(6)} SOL\n\nExplorer: https://solscan.io/account/${TREASURY}\n\nThis bot verifies incoming deposits only. It does not move treasury funds.`, { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } });
}
async function showStatus(ctx: Context) {
  const s = await getChainStatus();
  const configured = PACKAGE_NAMES.filter(name => config.PACKAGE_AMOUNTS[name] !== null).length;
  await present(ctx, [
    "ℹ️ REP AMM BOT STATUS", "", "Network: Solana Mainnet", `Slot: ${s.slot}`,
    `REP mint account: ${s.mintExists ? "Found" : "Not found"}`, `Mint owner: ${s.mintOwner ?? "n/a"}`,
    `Decimals: ${s.decimals}`, `Supply: ${s.supply}`, `Treasury SOL: ${s.treasurySol.toFixed(6)}`,
    "Market data: DexScreener", `Package amounts configured: ${configured}/4`,
    "Funding verification: native SOL / finalized", "Liquidity execution: DISABLED"
  ].join("\n"), { reply_markup: mainMenu() });
}
async function showPackages(ctx: Context) {
  const keyboard = new InlineKeyboard()
    .text("🧱 FLOOR", "package:FLOOR").text("🚀 MOMENTUM", "package:MOMENTUM").row()
    .text("🔥 TRENDING", "package:TRENDING").text("🐋 WHALE ACCUMULATION", "package:WHALE ACCUMULATION").row()
    .text("⬅️ Main menu", "home");
  await present(ctx, "📦 REP OPERATION PACKAGES\n\nChoose a package to review its configured SOL funding amount and treasury destination. Funding is enabled only for packages with an explicit amount configured by the operator.", { reply_markup: keyboard });
}
function parseLamports(sol: string): number {
  const [whole, fraction = ""] = sol.split(".");
  const value = BigInt(whole!) * 1_000_000_000n + BigInt((fraction + "000000000").slice(0, 9));
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Configured amount is too large.");
  return Number(value);
}
async function showPackage(ctx: Context, name: PackageName) {
  const amount = config.PACKAGE_AMOUNTS[name];
  if (!amount) {
    await present(ctx, `📦 ${name}\n\nFunding amount: NOT CONFIGURED\n\nAn operator must set the package's SOL allocation in the deployment environment before this package can accept funding.`, {
      reply_markup: new InlineKeyboard().text("📦 Back to packages", "packages").text("🏠 Main menu", "home")
    });
    return;
  }
  const keyboard = new InlineKeyboard().text("💰 Fund this package", `fund:${name}`).row().text("📦 Back to packages", "packages").text("🏠 Main menu", "home");
  await present(ctx, [
    `📦 ${name}`, "", `Funding amount: ${amount} SOL`,
    `Treasury: ${TREASURY}`, "Asset: Native SOL",
    "Verification: Solana finalized transaction", "",
    "After selecting Fund, send exactly one native SOL transfer for the amount above, then paste its transaction signature here.",
    "A deposit is a funding receipt only; it does not trigger an AMM trade or liquidity deployment."
  ].join("\n"), { reply_markup: keyboard });
}
async function showJobs(ctx: Context) {
  const userId = ctx.from?.id;
  if (!userId) return;
  const jobs = await listJobs(userId);
  if (!jobs.length) {
    await present(ctx, "📋 MY JOBS\n\nNo verified funding jobs found for your Telegram account.", { reply_markup: mainMenu() });
    return;
  }
  const lines = jobs.slice(0, 10).map((job, index) => [
    `${index + 1}. ${job.packageName} — ${job.status}`,
    `Amount: ${job.amountSol} SOL`,
    `From: ${job.sourceWallet}`,
    `Signature: ${job.signature}`,
    `Slot: ${job.slot}`,
    `Explorer: https://solscan.io/tx/${job.signature}`
  ].join("\n"));
  await present(ctx, "📋 MY JOBS\n\n" + lines.join("\n\n"), { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } });
}
async function safeAction(ctx: Context, action: () => Promise<void>) {
  try { await action(); }
  catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await present(ctx, `Request failed: ${message}`, { reply_markup: mainMenu() });
  }
}
export function createBot() {
  const bot = new Bot(config.TELEGRAM_BOT_TOKEN);
  bot.command(["start", "help"], async ctx => {
    if (!adminOnly(ctx)) return;
    await ctx.reply(await homeText(), { reply_markup: mainMenu() });
  });
  bot.command("status", async ctx => { if (adminOnly(ctx)) await safeAction(ctx, () => showStatus(ctx)); });
  bot.command("market", async ctx => { if (adminOnly(ctx)) await safeAction(ctx, () => showMarket(ctx)); });
  bot.command("treasury", async ctx => { if (adminOnly(ctx)) await safeAction(ctx, () => showTreasury(ctx)); });
  bot.command("jobs", async ctx => { if (adminOnly(ctx)) await safeAction(ctx, () => showJobs(ctx)); });

  bot.callbackQuery(/.*/, async ctx => {
    if (!adminOnly(ctx)) { await ctx.answerCallbackQuery({ text: "Not authorized" }); return; }
    const data = ctx.callbackQuery.data;
    await ctx.answerCallbackQuery();
    await safeAction(ctx, async () => {
      switch (data) {
        case "home": await present(ctx, await homeText(), { reply_markup: mainMenu() }); break;
        case "market": await showMarket(ctx); break;
        case "pool": await showPool(ctx); break;
        case "packages": await showPackages(ctx); break;
        case "treasury": await showTreasury(ctx); break;
        case "jobs": await showJobs(ctx); break;
        case "status": await showStatus(ctx); break;
        default: {
          if (data.startsWith("package:")) {
            const name = data.slice(8) as PackageName;
            if (PACKAGE_NAMES.includes(name)) await showPackage(ctx, name);
          } else if (data.startsWith("fund:")) {
            const name = data.slice(5) as PackageName;
            const amount = config.PACKAGE_AMOUNTS[name];
            const userId = ctx.from.id;
            if (!PACKAGE_NAMES.includes(name) || !amount) throw new Error("This package is not configured for funding.");
            pendingFunding.set(userId, { packageName: name, amountSol: amount });
            await present(ctx, `Funding selected: ${name}\nAmount: ${amount} SOL\nTreasury: ${TREASURY}\n\nSend the exact amount in one native SOL transfer, wait for finalized confirmation, then paste the transaction signature in this chat.\n\nNo private key or seed phrase is needed.`, { reply_markup: new InlineKeyboard().text("Cancel", "cancel_funding") });
          } else if (data === "cancel_funding") {
            pendingFunding.delete(ctx.from.id);
            await present(ctx, "Funding verification cancelled.", { reply_markup: mainMenu() });
          }
        }
      }
    });
  });

  bot.on("message:text", async ctx => {
    if (!adminOnly(ctx)) return;
    const pending = pendingFunding.get(ctx.from.id);
    if (!pending) return;
    const signature = ctx.message.text.trim();
    if (signature.startsWith("/")) return;
    await ctx.reply("Checking transaction on Solana Mainnet at finalized commitment…");
    try {
      const verified = await verifyTreasurySolTransfer(signature, parseLamports(pending.amountSol));
      const jobId = `REP-${verified.slot}-${verified.signature.slice(0, 8)}`;
      await addVerifiedJob({
        id: jobId, packageName: pending.packageName, amountSol: pending.amountSol,
        telegramUserId: ctx.from.id, sourceWallet: verified.source, treasuryWallet: verified.destination,
        signature: verified.signature, slot: verified.slot, blockTime: verified.blockTime,
        status: "FUNDED_VERIFIED", createdAt: new Date().toISOString()
      });
      pendingFunding.delete(ctx.from.id);
      await ctx.reply([
        "✅ FUNDING VERIFIED",
        "",
        `Package: ${pending.packageName}`,
        `Amount received: ${pending.amountSol} SOL`,
        `From: ${verified.source}`,
        `Treasury: ${verified.destination}`,
        `Slot: ${verified.slot}`,
        `Job: ${jobId}`,
        `Transaction: https://solscan.io/tx/${verified.signature}`,
        "",
        "Status: FUNDED_VERIFIED",
        "This confirms the deposit only. Liquidity processing has not been executed."
      ].join("\n"), { reply_markup: mainMenu(), link_preview_options: { is_disabled: true } });
    } catch (error) {
      await ctx.reply(`Could not verify this deposit: ${error instanceof Error ? error.message : "unknown error"}\n\nYour funding selection is still active; you can retry with the correct transaction signature.`);
    }
  });

  bot.catch(error => console.error("Telegram bot error:", error.message));
  return bot;
}
