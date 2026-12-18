// Lantern Tide Duel — hand-in program (Node 22, standard library only).
// Copies the static game and its screenshots beside this file into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere), then writes
// dossier.json there with the vendored make.fun library so the judge can read
// exactly what was handed in. Run locally with:
//   MAKEFUN_OUTPUT_DIR=/tmp/lantern-out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ beside main.ts`);
  cpSync(from, join(outputDir, name), { recursive: true });
}

// Preflight the two mistakes a maker can actually fix before handing in:
// a missing entry page, and a screenshots folder outside the 3–4 image rule.
function preflight(): string[] {
  const notes: string[] = [];
  const index = join(repoRoot, 'game', 'index.html');
  if (!existsSync(index)) throw new Error('game/index.html is missing');
  notes.push(`game/index.html ${statSync(index).size} bytes`);
  const shots = readdirSync(join(repoRoot, 'screenshots')).filter((n) => !n.startsWith('.'));
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`screenshots/ holds ${shots.length} files; the gate wants 3 or 4`);
  }
  for (const name of shots.sort()) {
    notes.push(`screenshots/${name} ${statSync(join(repoRoot, 'screenshots', name)).size} bytes`);
  }
  return notes;
}

const notes = preflight();
mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');
writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, CAPS));
console.log(`Lantern Tide Duel handed in to ${outputDir}`);
for (const note of notes) console.log(`  ${note}`);
