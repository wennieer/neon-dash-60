/**
 * SOLAR FLUX entrypoint for make.fun.
 *
 * Copies the sibling `game/` and `screenshots/` directories into the
 * output directory and generates `dossier.json` there.
 *
 * Local run:
 *   MAKEFUN_OUTPUT_DIR=out node main.ts
 *
 * When MAKEFUN_OUTPUT_DIR is not set, output goes to `/output`, which is
 * where the make.fun runner expects the submission bundle.
 */

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

/** Log a short progress step so local and runner logs stay readable. */
function logStep(message: string): void {
  console.log(`[solar-flux] ${message}`);
}

/** Recursively copy a directory tree, creating the destination first. */
function copyTree(sourceDir: string, destinationDir: string): void {
  mkdirSync(destinationDir, { recursive: true });
  cpSync(sourceDir, destinationDir, { recursive: true });
}

// Directory containing this file; `game/` and `screenshots/` live beside it.
const here = fileURLToPath(new URL('.', import.meta.url));

// Output directory: overridden locally, `/output` on the make.fun runner.
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

logStep(`Preparing output directory: ${out}`);
mkdirSync(out, { recursive: true });

// The playable game bundle is required, so copy it unconditionally.
copyTree(join(here, 'game'), join(out, 'game'));
logStep('Copied game/ into the output directory.');

// Screenshots are optional on disk, but the output folder should always
// exist so downstream tooling sees a predictable layout.
mkdirSync(join(out, 'screenshots'), { recursive: true });
const screenshotsSource = join(here, 'screenshots');
if (existsSync(screenshotsSource)) {
  cpSync(screenshotsSource, join(out, 'screenshots'), { recursive: true });
  logStep('Copied screenshots/ into the output directory.');
} else {
  logStep('No screenshots/ directory found; leaving the output folder empty.');
}

// Submission caps enforced while building the dossier:
// - text_max_bytes:    dossier text payload may be at most 160 KiB.
// - screenshots.max:   at most 4 screenshots may be included.
// - screenshots.max_bytes: each screenshot may be at most 256 KiB.
// - game_max_files:    the game bundle may contain at most 993 files.
// - game_max_bytes:    the game bundle may total at most 48 MiB.
// - game_path_max_bytes: any single game file path may be at most
//   1000 bytes long.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierPath = join(out, 'dossier.json');
  writeFileSync(dossierPath, buildDossier(out, caps));
  logStep(`Dossier written to ${dossierPath}`);
} catch (err) {
  if (!(err instanceof DossierError)) {
    throw err;
  }
  console.error(`[solar-flux] Dossier rejected: ${err.message}`);
  console.error(
    '[solar-flux] Check the submission caps: screenshot count and size ' +
      '(max 4, 256 KiB each), game file count (max 993), total game ' +
      'size (max 48 MiB), and individual game path lengths ' +
      '(max 1000 bytes), then try again.',
  );
  process.exitCode = 1;
}
