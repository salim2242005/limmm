// Token launch radar: entry point for the make.fun token-radar-01 bounty.
//
// It reads the sealed DefiLlama snapshot, scores every protocol that has no
// token yet with the category-relative model in lib/model.ts, and writes the
// ranked board, the dashboard data, the static dashboard, the screenshots
// and the dossier the judge reads into the output directory.
//
// Run it outside the grading container with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
// Node 22 or newer, standard library only, no network.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { boardIssue, buildRadar, dataScript, parseSnapshot } from "./lib/model.ts";
import { buildDossier } from "./vendor/makefun-board.ts";

// Directory this file lives in, so dashboard/ and screenshots/ are found
// next to it no matter where the command runs from.
const rootDir = fileURLToPath(new URL(".", import.meta.url));

// Caps the scorer applies to its own output (see the gate reference):
// the text cap shapes the dossier bytes, the others refuse bad input.
const DOSSIER_TEXT_MAX_BYTES = 65_536;
const SHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

// Read a --flag <value> (or --flag=<value>) from the command line.
function readFlag(flag: string, fallback: string): string {
  const argv = process.argv;
  const spot = argv.indexOf(`--${flag}`);
  if (spot >= 0 && spot + 1 < argv.length) return argv[spot + 1] as string;
  const joined = argv.find((entry) => entry.startsWith(`--${flag}=`));
  return joined === undefined ? fallback : joined.slice(flag.length + 3);
}

function fail(message: string, code: number): never {
  process.stderr.write(message);
  process.exit(code);
}

const inputGiven = readFlag("input", "/input");
const snapshotPath = inputGiven.endsWith(".json")
  ? inputGiven
  : join(inputGiven, "snapshot.json");
if (!existsSync(snapshotPath)) {
  fail(
    `token radar: no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input\n`,
    2,
  );
}
const outputDir = readFlag("output", process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

const snapshot = parseSnapshot(readFileSync(snapshotPath, "utf8"));
const built = buildRadar(snapshot);
const board = built.board;
const radar = built.radar;
const problem = boardIssue(board, snapshot);
if (problem !== null) {
  fail(`token radar: the model wrote a board the gate refuses: ${problem}\n`, 1);
}

// Copy the regular files of one directory into another, skipping dotfiles,
// and report the names copied.
function copyDir(source: string, target: string): string[] {
  if (!existsSync(source)) return [];
  mkdirSync(target, { recursive: true });
  const names: string[] = [];
  for (const entry of readdirSync(source)) {
    if (entry.startsWith(".")) continue;
    const from = join(source, entry);
    if (!statSync(from).isFile()) continue;
    copyFileSync(from, join(target, entry));
    names.push(entry);
  }
  return names;
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, "board.json"), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outputDir, "data.js"), dataScript(radar));

copyDir(join(rootDir, "dashboard"), join(outputDir, "dashboard"));
const shots = copyDir(join(rootDir, "screenshots"), join(outputDir, "screenshots"));
const enoughShots = shots.length >= 3;
if (!enoughShots) {
  fail(
    `token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? "" : "s"}: hand in 3, the board, a detail view and a filtered view\n`,
    1,
  );
}
for (const shot of shots) {
  if (!SHOT_NAME.test(shot)) {
    fail(
      `token radar: screenshots/${shot}: a name is letters, digits and . _ -, 1 to 128 characters\n`,
      1,
    );
  }
}

// The dossier comes last: the scorer rebuilds it from this output and
// compares the bytes, so it must see the finished board and dashboard.
writeFileSync(
  join(outputDir, "dossier.json"),
  buildDossier(outputDir, {
    text_max_bytes: DOSSIER_TEXT_MAX_BYTES,
    screenshots: SHOT_LIMITS,
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

const summary =
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows ranked (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
  `token radar: wrote ${join(outputDir, "board.json")}, ${join(outputDir, "data.js")}, ${join(outputDir, "dashboard")} (3 files), ${join(outputDir, "screenshots")} (${shots.length} images) and ${join(outputDir, "dossier.json")}\n`;
process.stdout.write(summary);
