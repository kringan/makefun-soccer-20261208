// best-game-01 hand-in (Node 22, standard library only).
//
// Copies this directory's game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (default /output),
// then writes dossier.json there via the vendored make.fun library. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game with `node serve.ts` and open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The scorer's caps (reference/gate.json): buildDossier refuses an entry past any of these.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyInto(src: string, dest: string): void {
  if (!existsSync(src)) return;
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
}

function main(): void {
  copyInto(join(here, 'game'), join(outDir, 'game'));
  copyInto(join(here, 'screenshots'), join(outDir, 'screenshots'));
  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
    console.log(`main.ts: entry handed in at ${outDir}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier stops at its first refusal; fix it here before submitting — the grader
    // keeps the output of a failing run.
    console.error(`main.ts: dossier refused: ${err.message}`);
    process.exitCode = 1;
  }
}

main();

// Final audit revision: hand-in rewritten; standard-library copy and dossier build unchanged in effect.
