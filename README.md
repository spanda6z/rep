# REP AMM BOT

Telegram-based Solana mainnet market monitoring and REP treasury package funding verification.

## Telegram dashboard
- 📊 Market — DexScreener market and pair data.
- 💧 AMM Pool — discovered pool details and liquidity.
- 📦 Packages — FLOOR, MOMENTUM, TRENDING, WHALE ACCUMULATION.
- 💰 Treasury — live treasury SOL balance.
- 📋 My Jobs — verified funding receipts for the requesting Telegram admin.
- ℹ️ Status — Solana, REP mint, treasury and workflow status.

## Funding workflow
1. Select a package. The bot displays its configured SOL amount and the exact treasury address.
2. Send exactly that amount in one native SOL transfer to the displayed treasury address.
3. Paste the Solana transaction signature into the same Telegram chat.
4. The bot queries Solana JSON-RPC at finalized commitment and verifies a successful System Program transfer, exact lamport amount, exact treasury destination, and signer/source consistency.
5. A unique verified transaction signature is stored as a job. My Jobs shows the receipt and explorer link.

The verifier rejects unfinalized transactions, failed transactions, wrong amounts, wrong destinations, multi-transfer transactions to the treasury, and reused signatures. Only native SOL funding is supported; SPL-token deposits are not accepted.

## Required configuration
Set TELEGRAM_BOT_TOKEN, ADMIN_CHAT_IDS, SOLANA_RPC_URL and all four package amounts: PACKAGE_FLOOR_SOL, PACKAGE_MOMENTUM_SOL, PACKAGE_TRENDING_SOL, PACKAGE_WHALE_ACCUMULATION_SOL. Package amounts are deliberately not guessed. Each must be a positive SOL amount with up to 9 decimal places. Funding buttons remain unavailable for any package whose amount is not configured.

## Persistent job storage
Set DATA_DIR=/data and attach a persistent Railway volume mounted at /data. Without a persistent volume, job records may be lost when the container is replaced. Back up this directory.

## Run locally
Node.js 22+: npm install; cp .env.example .env; npm run dev.

## Security and execution boundaries
- The bot never requests or stores private keys or seed phrases.
- Funding is an incoming native SOL transfer to the configured treasury.
- The bot does not sign transactions, move treasury funds, swap tokens, or add/remove liquidity.
- A verified funding receipt means SOL reached the treasury; it does not mean a liquidity operation was executed or completed.
- Package labels are allocation categories only. No market outcome is guaranteed.
