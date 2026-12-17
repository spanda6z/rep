import { config } from "./config.js";
import { createBot } from "./bot.js";
import { isSolanaAddress } from "./base58.js";

if (!isSolanaAddress(config.REP_MINT)) throw new Error("Configured REP mint is not a valid Solana public key");
if (!isSolanaAddress(config.TREASURY_WALLET)) throw new Error("Configured treasury is not a valid Solana public key");

const bot = createBot();
await bot.start({
  onStart: info => console.log(`REP AMM BOT started as @${info.username}; execution disabled.`)
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    console.log(`Received ${signal}; stopping bot.`);
    bot.stop();
  });
}
