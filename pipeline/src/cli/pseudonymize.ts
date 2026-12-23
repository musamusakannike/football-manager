import { runPseudonymizeStage } from "../stages/pseudonymize.js";
import { logger } from "../lib/log.js";

function main() {
  try {
    logger.info("Starting pipeline pseudonymize & review export stage...");
    runPseudonymizeStage();
  } catch (err) {
    logger.error("Pseudonymize stage failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
