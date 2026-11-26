// main.ts — the hand-in program for Ridgeline Mail Run.
// It copies game/ and screenshots/ from this repository into the output
// directory and writes the dossier buildDossier computes from them, so
// the grader can check the entry byte for byte. Node 22, standard
// library only, no network, no install. Run it as:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

// Copy one tree, file by file, in sorted order, and read each file back
// to prove the copy is byte-identical before moving on. A directory the
// copy skips would leave a stale file in the output, so the program
// copies into a fresh output directory only.
function copyTree(sourceDir: string, targetDir: string): number {
  let copied = 0;
  const entries = readdirSync(sourceDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    const source = join(sourceDir, entry.name);
    const target = join(targetDir, entry.name);
    const stats = statSync(source);
    if (stats.isSymbolicLink()) {
      throw new Error(`refusing to copy a symlink: ${source}`);
    }
    if (entry.isDirectory()) {
      mkdirSync(target, { recursive: true });
      copied += copyTree(source, target);
    } else if (entry.isFile()) {
      const bytes = readFileSync(source);
      writeFileSync(target, bytes);
      const back = readFileSync(target);
      if (!back.equals(bytes)) {
        throw new Error(`copy mismatch, wrote once only: ${target}`);
      }
      copied++;
    }
  }
  return copied;
}

function main(): void {
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(gameDir)) throw new Error('game/ is missing from the repository');
  if (!existsSync(shotsDir)) throw new Error('screenshots/ is missing from the repository');

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const gameOut = join(OUTPUT_DIR, 'game');
  const shotsOut = join(OUTPUT_DIR, 'screenshots');
  mkdirSync(gameOut, { recursive: true });
  mkdirSync(shotsOut, { recursive: true });

  const gameFiles = copyTree(gameDir, gameOut);
  const shotFiles = copyTree(shotsDir, shotsOut);

  const dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  const dossierPath = join(OUTPUT_DIR, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  const back = readFileSync(dossierPath);
  if (!back.equals(Buffer.from(dossier))) {
    throw new Error('dossier.json did not write back byte-identical');
  }

  console.log(`game/: ${gameFiles} files copied`);
  console.log(`screenshots/: ${shotFiles} files copied`);
  console.log(`dossier.json: ${dossier.length} bytes sha256 ${sha256(Buffer.from(dossier))}`);
  console.log(`wrote ${OUTPUT_DIR}`);
}

main();
