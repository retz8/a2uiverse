/**
 * Generates the registry snapshot (task-11.5 decision 10): the seven catalog packages of the apps
 * repo at the commit `appsCheckout` pins, from one checkout of it installed once, packed by
 * Stellify where the checkout holds them, each artifact
 * filed under its id, and the catalog table beside them, the client's own catalogs first, as the
 * orchestrator's table lists them. Beside them, a second build of Shop A's catalog — the same
 * package, one theme token changed — packed but never in the table: the build the replay suite's
 * per-paint builds test moves a canvas onto (task-15.10 decision 11), its id and the first's in
 * `second-build.json`. Git-ignored, never committed; rebuilt from scratch every run.
 */
import {spawnSync} from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {artifactIdOf, BASIC_CATALOG_ID} from '@a2uiverse/sdk';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import {stellify, writeArtifact} from '@a2uiverse/stellify';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'registry');
const artifacts = join(out, 'artifacts');
const staging = join(root, 'dist', 'staging');

const {appsCheckout} = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/**
 * The apps repo at the pinned commit, fetched and installed once into `.checkout/<commit>`, kept
 * across builds and outside any `node_modules`, where TypeScript would not name its types. Its own
 * install, by its own lockfile, builds each catalog package; the outer pnpm's variables are left
 * out, so the install is the apps repo's alone.
 */
function checkout({repository, commit}) {
  const dir = join(root, '.checkout', commit);
  const ready = join(dir, '.a2uiverse-ready');
  if (existsSync(ready)) return dir;
  rmSync(dir, {recursive: true, force: true});
  mkdirSync(dir, {recursive: true});
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(npm_|pnpm_)/i.test(key)),
  );
  const run = (command, args) => {
    const done = spawnSync(command, args, {cwd: dir, env, stdio: 'inherit'});
    if (done.status !== 0) throw new Error(`${command} ${args.join(' ')} failed in ${dir}`);
  };
  run('git', ['init', '-q']);
  run('git', ['fetch', '-q', '--depth', '1', repository, commit]);
  run('git', ['checkout', '-q', 'FETCH_HEAD']);
  run('pnpm', ['install', '--frozen-lockfile']);
  writeFileSync(ready, `${commit}\n`);
  return dir;
}

const apps = checkout(appsCheckout);

rmSync(join(root, 'dist'), {recursive: true, force: true});
mkdirSync(artifacts, {recursive: true});

/** A packed artifact written and filed under its id. */
async function fileArtifact(result) {
  const dir = await writeArtifact(result);
  const id = await artifactIdOf(readFileSync(join(dir, 'artifact.json')));
  renameSync(dir, join(artifacts, id));
  return id;
}

const rows = [];
for (const [name, path] of Object.entries(appsCheckout.catalogs).sort()) {
  const packageDir = join(apps, path);
  const result = await stellify(packageDir, {outDir: join(staging, name)});
  if (result.findings.length > 0) {
    const findings = result.findings.map(f => `  ${f.file}: ${f.reason}`).join('\n');
    throw new Error(`${name} does not pack:\n${findings}`);
  }
  const id = await fileArtifact(result);
  rows.push({catalogId: result.descriptor.catalogId, artifact: id, entry: result.descriptor.entry});
  console.log(`✓ ${name} → ${id}`);
}

// Shop A's second build: its accent changed in a copy of the built package, in both appearances,
// so the move shows in dark as in light (task-15.11 decision 49) — the dark accent the light one
// shifted as Shop A's own pair is — on the primary colour and on the secondary ones, the tint the
// new accent's as Shop A's is its own; its dependencies linked from where the package sits, never
// copied.
const SECOND = 'shop-a-catalog';
const ACCENTS = [
  [`'--a2ui-color-primary': '#8a5a2b'`, `'--a2ui-color-primary': '#2b6a8a'`],
  [`'--a2ui-color-secondary': '#f4efe8'`, `'--a2ui-color-secondary': '#eaf0f3'`],
  [`'--a2ui-color-on-secondary': '#8a5a2b'`, `'--a2ui-color-on-secondary': '#2b6a8a'`],
  [`'--a2ui-color-primary': '#d69a5f'`, `'--a2ui-color-primary': '#77aabe'`],
  [`'--a2ui-color-secondary': '#423831'`, `'--a2ui-color-secondary': '#2f3c44'`],
  [`'--a2ui-color-on-secondary': '#d69a5f'`, `'--a2ui-color-on-secondary': '#77aabe'`],
];
{
  const packageDir = join(apps, appsCheckout.catalogs[SECOND]);
  const copy = join(staging, `${SECOND}-second`, 'package');
  mkdirSync(copy, {recursive: true});
  for (const part of ['package.json', 'catalogs', 'dist']) {
    cpSync(join(packageDir, part), join(copy, part), {recursive: true});
  }
  symlinkSync(realpathSync(join(packageDir, 'node_modules')), join(copy, 'node_modules'));
  const provider = join(copy, 'dist', 'provider.js');
  let source = readFileSync(provider, 'utf8');
  for (const [accent, second] of ACCENTS) {
    if (!source.includes(accent)) throw new Error(`${SECOND} no longer sets ${accent}`);
    source = source.replace(accent, second);
  }
  writeFileSync(provider, source);
  const result = await stellify(copy, {outDir: join(staging, `${SECOND}-second-out`)});
  if (result.findings.length > 0) throw new Error(`${SECOND}'s second build does not pack`);
  const second = await fileArtifact(result);
  const first = rows.find(row => row.catalogId === result.descriptor.catalogId);
  writeFileSync(
    join(out, 'second-build.json'),
    `${JSON.stringify({catalogId: result.descriptor.catalogId, first: first.artifact, second}, null, 2)}\n`,
  );
  console.log(`✓ ${SECOND}, a second build → ${second}`);
}

// The tag fixture (task-23.1 decision 10): a catalog of plain `HTMLElement` entries in this repo,
// packed at two builds — the second its accent changed, and the gap its sheet writes on `:root`
// (task-23.8 decision 10) — and once more under a second catalog id that gives the same tags; none
// in the table, each filed under its id, the three in `tag-builds.json` for the replay suite's
// tests of the tags the client names for each build and of the rules it lands on a build's frame.
const TAG_FIXTURE = join(root, 'fixtures', 'tag-catalog');
const TAG_ACCENT = [`const ACCENT = '#1f7a4d';`, `const ACCENT = '#7a1f5c';`];
const TAG_GAP = ['--tag-catalog-gap: 12px;', '--tag-catalog-gap: 20px;'];
const TWIN_ID = [
  'https://example.com/a2uiverse/tag-catalog/v1.0/catalog.json',
  'https://example.com/a2uiverse/tag-twin/v1.0/catalog.json',
];
/** The fixture packed from a copy with each of `changes` made in `files`. */
async function packTagFixture(name, changes) {
  const copy = join(staging, name, 'package');
  cpSync(TAG_FIXTURE, copy, {recursive: true});
  for (const [file, [from, to]] of changes) {
    const path = join(copy, file);
    const source = readFileSync(path, 'utf8');
    if (!source.includes(from))
      throw new Error(`the tag fixture's ${file} no longer holds ${from}`);
    writeFileSync(path, source.replaceAll(from, to));
  }
  const result = await stellify(copy, {outDir: join(staging, `${name}-out`)});
  if (result.findings.length > 0) {
    const findings = result.findings.map(f => `  ${f.file}: ${f.reason}`).join('\n');
    throw new Error(`the tag fixture (${name}) does not pack:\n${findings}`);
  }
  return {catalogId: result.descriptor.catalogId, build: await fileArtifact(result)};
}
{
  const first = await packTagFixture('tag-first', []);
  const second = await packTagFixture('tag-second', [
    ['lib/index.js', TAG_ACCENT],
    ['lib/stack.css', TAG_GAP],
  ]);
  const twin = await packTagFixture('tag-twin', [
    ['lib/index.js', TWIN_ID],
    ['catalogs/v1.0/catalog.json', TWIN_ID],
  ]);
  writeFileSync(
    join(out, 'tag-builds.json'),
    `${JSON.stringify({catalogId: first.catalogId, first: first.build, second: second.build, twin}, null, 2)}\n`,
  );
  console.log(`✓ the tag fixture → ${first.build}, ${second.build}; its twin → ${twin.build}`);
}

// The navigation fixture (task-23.5 decision 5): a catalog of plain `HTMLElement` entries whose
// containers draw their children inside their own shadow roots, open or closed; packed once, not in
// the table, filed under its id and named in `nav-build.json` for the replay suite's navigation
// into shadow roots.
{
  const result = await stellify(join(root, 'fixtures', 'nav-catalog'), {
    outDir: join(staging, 'nav-out'),
  });
  if (result.findings.length > 0) {
    const findings = result.findings.map(f => `  ${f.file}: ${f.reason}`).join('\n');
    throw new Error(`the navigation fixture does not pack:\n${findings}`);
  }
  const build = await fileArtifact(result);
  writeFileSync(
    join(out, 'nav-build.json'),
    `${JSON.stringify({catalogId: result.descriptor.catalogId, build}, null, 2)}\n`,
  );
  console.log(`✓ the navigation fixture → ${build}`);
}
rmSync(staging, {recursive: true, force: true});

const table = [
  ...[BASIC_CATALOG_ID, SHELL_CATALOG_ID].map(catalogId => ({catalogId, provided: 'client'})),
  ...rows.sort((a, b) => (a.catalogId < b.catalogId ? -1 : 1)),
];
writeFileSync(join(out, 'catalogs.json'), `${JSON.stringify(table, null, 2)}\n`);
console.log(`✓ the registry snapshot, ${rows.length} artifacts → ${out}`);
