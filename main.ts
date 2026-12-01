// Entry point for the token launch radar (token-radar-01).
//
// What it does, in order:
//   1. Locate the sealed snapshot: --input names either the snapshot file itself
//      or the directory holding it (default /input, where the grader mounts it).
//   2. Score the snapshot with the radar-2 model in lib/model.ts and let the
//      model's own gate reject a malformed board before anything is written.
//   3. Emit board.json (the ranked rows) and data.js (the same data packaged
//      for the static dashboard) into the output directory.
//   4. Copy dashboard/ and screenshots/ across, enforcing the handover rules:
//      at least three screenshots with plain file names.
//   5. Write dossier.json last, because the vendored builder summarises the
//      finished output directory and the scorer compares its bytes.
//
// The output directory is --output, else $MAKEFUN_OUTPUT_DIR, else /output.
// Local run:  MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { buildDossier } from './vendor/makefun-board.ts';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Caps the dossier builder is told to enforce (from the competition gate):
// free text is truncated at 64 KiB, screenshots and the dashboard are only
// refused when they pass their count/byte limits.
const DOSSIER_TEXT_LIMIT = 65_536;
const DOSSIER_SCREENSHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const DOSSIER_DASHBOARD_LIMITS = { max_files: 400, max_bytes: 4_194_304 };
const SCREENSHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const repoDir = fileURLToPath(new URL('.', import.meta.url));

/** Read a `--name value` or `--name=value` flag, falling back when absent. */
function flagValue(name: string, fallback: string): string {
  const args = process.argv.slice(2);
  const pair = args.find((a) => a.startsWith(`--${name}=`));
  if (pair !== undefined) return pair.slice(name.length + 3);
  const at = args.indexOf(`--${name}`);
  return at >= 0 && at + 1 < args.length ? args[at + 1]! : fallback;
}

/** Fail with a message on stderr and the given exit code. */
function fail(code: number, message: string): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/**
 * Copy the regular files of one directory into another, skipping dotfiles.
 * Returns the names copied, in directory order.
 */
function copyDirectory(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const source = join(from, name);
    if (!statSync(source).isFile()) continue;
    copyFileSync(source, join(to, name));
    names.push(name);
  }
  return names;
}

function main(): void {
  const inputArg = flagValue('input', '/input');
  const snapshotPath = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
  if (!existsSync(snapshotPath)) {
    fail(2, `no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`);
  }
  const outDir = flagValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
  const { board, radar } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) fail(1, `the model wrote a board the gate refuses: ${issue}`);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(outDir, 'data.js'), dataScript(radar));

  copyDirectory(join(repoDir, 'dashboard'), join(outDir, 'dashboard'));
  const shots = copyDirectory(join(repoDir, 'screenshots'), join(outDir, 'screenshots'));
  if (shots.length < 3) {
    fail(1, `screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
  }
  for (const name of shots) {
    if (!SCREENSHOT_NAME.test(name)) {
      fail(1, `screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
    }
  }

  // Last write of the run: the dossier summarises everything above.
  const dossier = buildDossier(outDir, {
    text_max_bytes: DOSSIER_TEXT_LIMIT,
    screenshots: DOSSIER_SCREENSHOT_LIMITS,
    dashboard: DOSSIER_DASHBOARD_LIMITS,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  process.stdout.write(
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
      `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (3 files), ${join(outDir, 'screenshots')} (${shots.length} images) and ${join(outDir, 'dossier.json')}\n`,
  );
}

main();
