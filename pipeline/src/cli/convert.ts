import { runConvertStage } from "../stages/convert.js";
import { logger } from "../lib/log.js";

async function main() {
  try {
    logger.info("Starting pipeline convert stage...");
    await runConvertStage();
  } catch (err) {
    logger.error("Convert stage failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
