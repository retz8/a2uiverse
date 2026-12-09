/**
 * The collision detector, static half: what the catalogs' stylesheets do to the page, read from
 * the registry snapshot's artifacts (task-11.5 decision 12). It enumerates whatever the snapshot
 * holds rather than naming catalogs.
 *
 * The rules are asserted against synthetic stylesheets first — a detector nobody has seen fail is
 * not a detector — and then run over the real roster.
 */
import {describe, it, expect} from 'vitest';
import {
  analyzeCss,
  findCollisions,
  readArtifactStyles,
  sharedDefinitions,
  type CatalogStyles,
  type Finding,
} from './collisionDetector';
import {SNAPSHOT_ARTIFACTS} from '../../../tests/snapshot';

/** Every artifact of the registry snapshot, its stylesheets read from its directory. */
const INSTALLED = SNAPSHOT_ARTIFACTS.map(artifact =>
  readArtifactStyles(artifact.package, artifact.dir),
);

const synthetic = (pkg: string, css: string): CatalogStyles => ({
  pkg,
  files: [],
  facts: analyzeCss(css),
});

describe('the detector itself', () => {
  it('records where a custom property is defined, not merely that it is', () => {
    const facts = analyzeCss(`
      :root { --text-primary: #000; }
      .vendor-scope { --text-primary: #111; --spacing: 4px; }
    `);
    expect([...(facts.definitions.get('--text-primary') ?? [])].sort()).toEqual([
      '.vendor-scope',
      ':root',
    ]);
    expect([...(facts.definitions.get('--spacing') ?? [])]).toEqual(['.vendor-scope']);
  });

  it('reads the last declaration of a block that ends without a semicolon, as a minified sheet writes it', () => {
    const facts = analyzeCss(
      '.stack{--overlap:calc(var(--size)*0.5);--overlap-three:calc(var(--size)*0.8)}@media (min-width:48rem){.stack{--size:var(--size-wide)}}',
    );
    expect([...(facts.definitions.get('--overlap-three') ?? [])]).toEqual(['.stack']);
    expect([...(facts.definitions.get('--size') ?? [])]).toEqual(['.stack']);
    expect(facts.reads.get('--size-wide')).toEqual({withFallback: 0, bare: 1});
  });

  it('reports nothing for a rule aimed at the document, which the loader lands on the frame (task-23.8 decision 11)', () => {
    const findings = findCollisions([
      synthetic(
        'reset-catalog',
        `body { margin: 0 }
         :root { --text-primary: #000; }
         html[data-theme=dark] { --text-primary: white; }
         .scope { color: var(--text-primary); }`,
      ),
    ]);
    expect(findings).toEqual([]);
  });

  it('reports an `@property` name two catalogs register differently, whitespace aside (task-23.8 decision 12)', () => {
    const register = (initial: string) =>
      `@property --tw-rotate-x { syntax: "*"; inherits: false; initial-value: ${initial}; }`;
    expect(
      findCollisions([
        synthetic('a-catalog', register('0deg')),
        synthetic(
          'b-catalog',
          '@property --tw-rotate-x{syntax:"*";inherits:false;initial-value:0deg}',
        ),
      ]),
    ).toEqual([]);
    expect(
      findCollisions([
        synthetic('a-catalog', register('0deg')),
        synthetic('b-catalog', register('90deg')),
      ]),
    ).toEqual([
      {rule: 'property-registration', name: '--tw-rotate-x', pkgs: ['a-catalog', 'b-catalog']},
    ]);
  });

  it('reports two layers two catalogs establish in opposite orders (task-23.8 decision 12)', () => {
    expect(
      findCollisions([
        synthetic('a-catalog', '@layer theme, base, components;'),
        synthetic('b-catalog', '@layer theme { .x { color: red; } } @layer components, utilities;'),
      ]),
    ).toEqual([]);
    expect(
      findCollisions([
        synthetic('a-catalog', '@layer theme, base;'),
        synthetic(
          'b-catalog',
          '@layer base { .x { color: red; } } @layer theme { .y { color: blue; } }',
        ),
      ]),
    ).toEqual([{rule: 'layer-order', names: ['theme', 'base'], pkgs: ['a-catalog', 'b-catalog']}]);
  });

  it('orders a nested layer by its full name, against its siblings alone', () => {
    const facts = analyzeCss('@layer primer { @layer components, base; } @layer primer.utilities;');
    expect(facts.layers).toEqual([
      'primer',
      'primer.components',
      'primer.base',
      'primer.utilities',
    ]);
    expect(
      findCollisions([
        synthetic('a-catalog', '@layer primer.base, base;'),
        synthetic('b-catalog', '@layer base, primer.base;'),
      ]),
    ).toEqual([]);
  });

  it('permits two catalogs defining the same name, each scoped to itself', () => {
    const findings = findCollisions([
      synthetic('a-catalog', '.a-scope { --text-primary: red; }'),
      synthetic('b-catalog', '.b-scope { --text-primary: blue; }'),
    ]);
    expect(findings).toEqual([]);
    expect(
      sharedDefinitions([
        synthetic('a-catalog', '.a-scope { --text-primary: red; }'),
        synthetic('b-catalog', '.b-scope { --text-primary: blue; }'),
      ]),
    ).toEqual(['--text-primary']);
  });

  it('fails a read the catalog cannot satisfy on its own', () => {
    const findings = findCollisions([
      synthetic('borrower', '.scope { color: var(--someone-elses-token); }'),
    ]);
    expect(findings).toEqual([
      {rule: 'unsatisfied-read', pkg: 'borrower', name: '--someone-elses-token'},
    ]);
  });

  it('holds only a catalog’s own sheets to its reads; any sheet it brings may satisfy one', () => {
    const own = analyzeCss('.scope { color: var(--fgColor-default); }');
    const all = analyzeCss(`
      .scope { color: var(--fgColor-default); }
      .scope { --fgColor-default: #1f2328; }
      .Avatar { width: var(--avatarSize); }
    `);
    // A design system's sheet reads a variable its component sets inline: not the catalog's read.
    expect(findCollisions([{pkg: 'designed', files: [], facts: all, ownReads: own.reads}])).toEqual(
      [],
    );
    // The catalog's own read with nothing defining it anywhere still fails.
    const bare = analyzeCss('.scope { color: var(--nowhere); }');
    expect(
      findCollisions([{pkg: 'designed', files: [], facts: all, ownReads: bare.reads}]),
    ).toEqual([{rule: 'unsatisfied-read', pkg: 'designed', name: '--nowhere'}]);
  });

  it('accepts an ambient read that carries an explicit fallback', () => {
    const findings = findCollisions([
      synthetic('polite', '.scope { color: var(--ambient, #1c2024); }'),
    ]);
    expect(findings).toEqual([]);
  });

  it('permits two catalogs styling the same class, each under its own scope', () => {
    // Styling an upstream hook under the catalog's scope class ships nothing new onto the
    // page; only the leading compound of a selector is DOM the catalog introduces.
    const findings = findCollisions([
      synthetic('a-catalog', '.a-scope .chip { color: red; }'),
      synthetic('b-catalog', '.b-scope .chip:hover { color: blue; }'),
    ]);
    expect(findings).toEqual([]);
  });

  it('fails a class or keyframe two catalogs both ship', () => {
    const findings = findCollisions([
      synthetic('a-catalog', '.card { color: red; } @keyframes fade { from { opacity: 0; } }'),
      synthetic('b-catalog', '.card { color: blue; } @keyframes fade { from { opacity: 1; } }'),
    ]);
    expect(findings).toContainEqual({
      rule: 'duplicate-class',
      name: 'card',
      pkgs: ['a-catalog', 'b-catalog'],
    });
    expect(findings).toContainEqual({
      rule: 'duplicate-keyframes',
      name: 'fade',
      pkgs: ['a-catalog', 'b-catalog'],
    });
  });

  it('fails a font family two catalogs both declare, as the page matches it', () => {
    const face = (family: string, file: string) =>
      `@font-face { font-family: ${family}; src: url(./${file}.woff2) format('woff2'); }`;
    const findings = findCollisions([
      synthetic('a-catalog', face("'Brand Sans'", 'a') + face("'Brand Sans'", 'a-bold')),
      synthetic('b-catalog', face('"brand sans"', 'b')),
    ]);
    expect(findings).toEqual([
      {rule: 'duplicate-font-face', name: 'brand sans', pkgs: ['a-catalog', 'b-catalog']},
    ]);
  });

  it('permits two catalogs each declaring a family of its own', () => {
    const findings = findCollisions([
      synthetic('a-catalog', "@font-face { font-family: 'a-catalog-sans'; src: url(./a.woff2); }"),
      synthetic('b-catalog', "@font-face { font-family: 'b-catalog-sans'; src: url(./b.woff2); }"),
    ]);
    expect(findings).toEqual([]);
  });
});

/**
 * Violations that exist today, each with an owner — a record, not an exemption.
 *
 * Owner rates-catalog, Florin's: the brain sets `--brn-select-width` on the select's list as it
 * opens, which no sheet can show; and the `focus-visible` both Primer and Tailwind are read to ship
 * is Primer's class and the prefix of Tailwind's `focus-visible:` classes.
 */
const florin = (finding: Finding) => 'pkg' in finding && finding.pkg === 'rates-catalog';
const ACCEPTED: Array<(finding: Finding) => boolean> = [
  finding =>
    florin(finding) && finding.rule === 'unsatisfied-read' && finding.name === '--brn-select-width',
  finding =>
    finding.rule === 'duplicate-class' &&
    finding.name === 'focus-visible' &&
    'pkgs' in finding &&
    finding.pkgs.includes('rates-catalog'),
];

describe('the registry snapshot’s catalogs', () => {
  it('brings no unaccounted CSS onto the page', () => {
    // A vendor bundle's own design-system sheets count: they are what actually lands. Primer's
    // arrive from `@primer/primitives` via github-catalog's Provider.
    const unaccounted = findCollisions(INSTALLED).filter(f => !ACCEPTED.some(known => known(f)));
    expect(JSON.stringify(unaccounted, null, 1)).toEqual('[]');
  });

  it('keeps the accepted list honest — a fixed violation must be removed from it', () => {
    const findings = findCollisions(INSTALLED);
    ACCEPTED.forEach((known, i) => {
      expect(findings.some(known), `accepted violation #${i} no longer occurs — delete it`).toBe(
        true,
      );
    });
  });

  it('enumerates the snapshot rather than naming it', () => {
    expect(INSTALLED.map(c => c.pkg)).toEqual(SNAPSHOT_ARTIFACTS.map(a => a.package));
    expect(INSTALLED.length).toBeGreaterThan(1);
  });

  it('actually reads the stylesheets a bundle brings with it', () => {
    // Guards the detector against silently scanning nothing: github-catalog's Provider imports
    // three @primer/primitives sheets, and those are the ones that land on the page.
    expect(INSTALLED.flatMap(c => c.files).some(f => f.endsWith('.css'))).toBe(true);
  });

  it('actually reads the typefaces the catalogs vendor', () => {
    // Gmail's, Calendar's, Linear's and CircleCI's catalogs each declare their own family.
    expect(INSTALLED.filter(c => c.facts.fontFaces.size > 0).length).toBeGreaterThan(1);
  });
});
