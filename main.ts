// STORMHOLD — make.fun hand-in program (Node 22, standard library only).
//
// Copies game/ and screenshots/ from beside this file into /output and
// writes /output/dossier.json with buildDossier from the kit's vendored
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs as a user that does not own /output, so this program
// NEVER removes or chmods /output itself: it deletes only the entries
// inside it (a readdirSync loop), then copies the fresh files in.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function clearOutputContents(dir: string): void {
  // Delete ONLY the contents of dir. Never rmSync/chmod dir itself: the
  // grader owns /output as root and runs this program as another user.
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyEntry(): void {
  clearOutputContents(out);
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  } else {
    mkdirSync(join(out, 'screenshots'), { recursive: true });
  }
}

// listHandInProblems walks what buildDossier will walk and names every
// refusal it can see on its own, so a local run reports all of them at
// once instead of stopping at the first one buildDossier meets.
function listHandInProblems(): string[] {
  const problems: string[] = [];
  const gameDir = join(out, 'game');
  const indexFile = join(gameDir, 'index.html');
  if (!existsSync(indexFile)) {
    problems.push('game/index.html is missing');
  } else if (lstatSync(indexFile).size > 1048576) {
    problems.push(`game/index.html is over 1 MiB`);
  }
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
    return problems;
  }
  const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  if (shots.length === 0) problems.push('screenshots/ holds no image');
  if (shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (max 4)`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: bad name (letters, digits, . _ -, not starting with . or -)`);
    }
    const size = lstatSync(join(shotsDir, name)).size;
    if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes (max 262144)`);
  }
  return problems;
}

function writeDossier(): void {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    const problems = listHandInProblems();
    const lines = problems.length > 0
      ? [`main.ts: no dossier.json written (${problems.length} problem${problems.length === 1 ? '' : 's'}):`, ...problems.map((p) => `  ${p}`)]
      : [`main.ts: no dossier.json written: ${err.message}`];
    lines.push(`(buildDossier stopped at the first it met: ${err.message})`);
    console.error(lines.join('\n'));
    process.exitCode = 1;
  }
}

// printHandInSummary reports what the run handed in: counts and bytes,
// so a local run shows the entry at a glance.
function printHandInSummary(): void {
  const countTree = (dir: string): { files: number; bytes: number } => {
    let files = 0;
    let bytes = 0;
    const stack = [dir];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const path = join(current, entry.name);
        if (entry.isDirectory()) stack.push(path);
        else if (entry.isFile()) {
          files++;
          bytes += lstatSync(path).size;
        }
      }
    }
    return { files, bytes };
  };
  const gameTree = countTree(join(out, 'game'));
  const shots = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'))
    : [];
  const dossierBytes = lstatSync(join(out, 'dossier.json')).size;
  console.log(`main.ts: handed in game/ (${gameTree.files} files, ${gameTree.bytes} bytes), screenshots/ (${shots.length}: ${shots.join(', ')}), dossier.json (${dossierBytes} bytes).`);
}

// Sanity: refuse to hand in a game whose index.html is missing.
const indexPath = join(here, 'game', 'index.html');
if (!existsSync(indexPath) || !lstatSync(indexPath).isFile()) {
  console.error('main.ts: game/index.html is missing — nothing to hand in.');
  process.exitCode = 1;
} else {
  copyEntry();
  if (process.exitCode !== 1) {
    writeDossier();
    if (process.exitCode !== 1) printHandInSummary();
  }
}
