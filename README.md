# REP AMM BOT

Telegram-based Solana mainnet monitoring and treasury operations for REP.

## Included
- Admin-only Telegram commands: `/start`, `/help`, `/status`, `/market`, `/treasury`.
- Validates the configured REP mint and treasury public keys.
- Reads mint account, token supply, treasury SOL balance, and token market/pool data.
- Uses DexScreener for market discovery and Solana JSON-RPC for on-chain reads.
- Safe-by-default: no swap, volume-generation, wallet-farming, or signing code exists.

## Configuration
Copy `.env.example` to `.env` and fill in:
- `TELEGRAM_BOT_TOKEN`
- `ADMIN_CHAT_IDS` (comma-separated numeric Telegram chat IDs; required)
- `SOLANA_RPC_URL` (use a reliable provider for production)

The REP mint and treasury defaults are prefilled. Do not put a seed phrase or private key in chat or commit it to Git.

## Run locally
Node.js 22+:
```bash
npm install
cp .env.example .env
npm run dev
```

## Commands
- `/status` — chain connectivity, mint account, supply, and treasury SOL balance.
- `/market` — latest DexScreener pairs for the configured mint.
- `/treasury` — treasury SOL balance and explorer link.

## Deployment
Deploy as a persistent Node.js worker (Railway is suitable). Set the environment variables in the hosting dashboard. Do not expose the Telegram token in logs.

## Execution status
Trading and liquidity execution are intentionally **not implemented**. Before adding any liquidity-management transaction path, identify and verify the exact REP pool, AMM program, pool authority, token program, and supported instruction format. Use a dedicated signing service or hardware-backed custody; never store a treasury seed phrase in this repository.
