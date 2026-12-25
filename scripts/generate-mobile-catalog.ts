import * as fs from "node:fs";
import * as path from "node:path";
import type { DatabaseFile } from "../src/engine";

const dbPath = path.resolve(__dirname, "../public/databases/default.json");
const outPath = path.resolve(__dirname, "../mobile/src/lib/clubCatalog.json");

const db = JSON.parse(fs.readFileSync(dbPath, "utf-8")) as DatabaseFile;
const catalog = {
  manifest: db.manifest,
  leagues: db.leagues,
  clubs: db.clubs,
};

fs.writeFileSync(outPath, JSON.stringify(catalog));
const fullSizeKb = (fs.statSync(dbPath).size / 1024).toFixed(1);
const catSizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(
  `Generated mobile/src/lib/clubCatalog.json (${catSizeKb} KB vs ${fullSizeKb} KB full DB; ${catalog.leagues.length} leagues, ${catalog.clubs.length} clubs)`,
);
