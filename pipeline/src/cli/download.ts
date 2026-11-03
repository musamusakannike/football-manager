import { downloadTransfermarktDataset } from "../sources/transfermarkt/download.js";
import { logger } from "../lib/log.js";

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");

  logger.info("Starting Transfermarkt dataset download...");
  try {
    const results = await downloadTransfermarktDataset({ force });
    logger.success(
      `Finished download process successfully (${results.length} tables processed).`
    );
  } catch (err) {
    logger.error("Download failed:", err);
    process.exit(1);
  }
}

main();

