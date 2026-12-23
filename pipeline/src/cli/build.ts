import { runBuildStage } from "../stages/build.js";
import { logger } from "../lib/log.js";

function main() {
  try {
    logger.info("Starting pipeline validate & build stage...");
    runBuildStage();
  } catch (err) {
    logger.error("Build stage failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
