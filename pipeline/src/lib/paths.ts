import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const PIPELINE_ROOT = path.resolve(currentDir, "../..");
export const PROJECT_ROOT = path.resolve(PIPELINE_ROOT, "..");

export const PIPELINE_CONFIG_DIR = path.resolve(PIPELINE_ROOT, "config");
export const PIPELINE_DATA_RAW_DIR = path.resolve(PIPELINE_ROOT, "data-raw");
export const PIPELINE_OUTPUT_DIR = path.resolve(PIPELINE_ROOT, "output");

export const TRANSFERMARKT_RAW_DIR = path.resolve(PIPELINE_DATA_RAW_DIR, "transfermarkt");

