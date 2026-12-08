// Meadow League — hand-in program for the make.fun best soccer game bounty (Node 22,
// standard library only). The game itself is the static site in game/ (index.html plus its
// ES modules: no build step, no library, no network request). This program copies game/
// and screenshots/ from beside this file into the output directory and writes
// /output/dossier.json with the kit's vendored buildDossier, exactly as the gate expects:
// the scorer rebuilds the dossier from the same files and compares it byte for byte.
//
// Run it locally the way the grader does:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and play the game with `node serve.ts` (http://localhost:8080).

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps, mirrored so a local run refuses anything the scorer would refuse:
// the dossier text is capped at 160 KiB, screenshots at 4 files of 256 KiB, and game/
// at 993 entries, 48 MiB in all, no path over 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Meadow League handed in: game/, screenshots/ and dossier.json written to', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`Meadow League hand-in refused: ${err.message}`);
  process.exitCode = 1;
}
