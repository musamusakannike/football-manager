import { runDiscoverStage } from "../stages/discover.js";
import { logger } from "../lib/log.js";

async function main() {
  logger.info("Starting pipeline discovery stage...");
  try {
    const result = await runDiscoverStage();
    logger.success(
      `Discovery completed: analyzed ${result.leagues.length} domestic leagues and ${result.quality.totalPlayers.toLocaleString()} players.`
    );
  } catch (err) {
    logger.error("Discovery failed:", err);
    process.exit(1);
  }
}

main();

