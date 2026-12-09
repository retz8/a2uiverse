/**
 * The collision detector's analysis half.
 *
 * Phase 2 puts several catalogs — several design systems — on one page at once. The client's
 * loader holds each catalog's rules to its own frames, a rule aimed at the document among them
 * (task-23.8 decision 1), but some names the page shares whatever a sheet's rules are held to, so
 * these can go wrong silently: two catalogs shipping the same class, keyframe or `@font-face`
 * family name; two registering one `@property` name differently, or establishing two layers in
 * opposite orders; and a catalog reading a variable it never defines, so its appearance depends on
 * whichever neighbour happens to be installed. None of these throw. None are visible to a vendor
 * testing its catalog alone — they exist only in composition.
 *
 * The rules are deliberately prefix-agnostic. `--a2ui-*` is only the set we happen to know about;
 * two design systems can independently ship `--text-primary` meaning different colours.
 */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

/** What an `@property` registration says of its name, each descriptor with its whitespace trimmed. */
export interface PropertyRegistration {
  syntax?: string;
  inherits?: string;
  initialValue?: string;
}

export interface StyleFacts {
  /** Custom property → the selectors it is defined under. */
  definitions: Map<string, Set<string>>;
  /** Custom property → how many reads of it carried an explicit fallback, and how many did not. */
  reads: Map<string, {withFallback: number; bare: number}>;
  classes: Set<string>;
  keyframes: Set<string>;
  /** Font families the catalog declares with `@font-face`, as the page matches them: lowercased. */
  fontFaces: Set<string>;
  /** `@property` name → its registration, the last in the sheet's order, as the page takes it. */
  properties: Map<string, PropertyRegistration>;
  /** Layer names in the order the catalog establishes them, a nested layer by its full name. */
  layers: string[];
}

const emptyFacts = (): StyleFacts => ({
  definitions: new Map(),
  reads: new Map(),
  classes: new Set(),
  keyframes: new Set(),
  fontFaces: new Set(),
  properties: new Map(),
  layers: [],
});

/** The layer names an `@layer` prelude establishes, each under the layers around it. */
function layersOf(prelude: string, stack: string[]): string[] {
  const names = /^@layer\b([^{;]*)/.exec(prelude)?.[1]?.trim();
  if (!names) return [];
  const around = stack
    .filter(entry => entry.startsWith('@layer'))
    .map(entry => /^@layer\s+([^\s,{]+)/.exec(entry)?.[1])
    .filter((name): name is string => name !== undefined);
  return names.split(',').map(name => [...around, name.trim()].join('.'));
}

const establish = (into: StyleFacts, names: string[]) => {
  for (const name of names) if (!into.layers.includes(name)) into.layers.push(name);
};

/**
 * Walk a stylesheet, tracking the selector each declaration sits under. Regex-level rather than a
 * real parser: enough to see where a custom property is defined and what a sheet reads, which is
 * all the rules below need.
 */
export function analyzeCss(css: string, into: StyleFacts = emptyFacts()): StyleFacts {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const stack: string[] = [];
  let prelude = '';

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '{') {
      establish(into, layersOf(prelude.trim(), stack));
      stack.push(prelude.trim());
      prelude = '';
    } else if (char === '}') {
      // A block's last declaration may end at its brace, as a minified sheet writes it.
      if (prelude.trim()) recordDeclaration(prelude, stack, into);
      stack.pop();
      prelude = '';
    } else if (char === ';') {
      if (prelude.trim().startsWith('@layer')) establish(into, layersOf(prelude.trim(), stack));
      else recordDeclaration(prelude, stack, into);
      prelude = '';
    } else {
      prelude += char;
    }
  }

  for (const match of text.matchAll(/@keyframes\s+([\w-]+)/g)) into.keyframes.add(match[1]);
  for (const block of text.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const family = /font-family\s*:\s*([^;]+)/.exec(block[1])?.[1];
    if (family)
      into.fontFaces.add(
        family
          .trim()
          .replace(/^(['"])(.*)\1$/, '$2')
          .toLowerCase(),
      );
  }
  for (const block of text.matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)) {
    const registration: PropertyRegistration = {};
    for (const descriptor of block[2]!.split(';')) {
      const colon = descriptor.indexOf(':');
      if (colon < 0) continue;
      const key = descriptor.slice(0, colon).trim();
      const value = descriptor.slice(colon + 1).trim();
      if (key === 'syntax') registration.syntax = value;
      else if (key === 'inherits') registration.inherits = value;
      else if (key === 'initial-value') registration.initialValue = value;
    }
    into.properties.set(block[1]!, registration);
  }
  return into;
}

function recordDeclaration(declaration: string, stack: string[], into: StyleFacts) {
  // The innermost selector that is not an at-rule is what this declaration is scoped to.
  const owner = [...stack].reverse().find(s => !s.startsWith('@')) ?? '';
  const defined = /(--[\w-]+)\s*:/.exec(declaration);
  if (defined) {
    const selectors = into.definitions.get(defined[1]) ?? new Set<string>();
    for (const part of owner.split(',')) selectors.add(part.trim());
    into.definitions.set(defined[1], selectors);
  }
  for (const read of declaration.matchAll(/var\(\s*(--[\w-]+)\s*(,?)/g)) {
    const seen = into.reads.get(read[1]) ?? {withFallback: 0, bare: 0};
    if (read[2] === ',') seen.withFallback++;
    else seen.bare++;
    into.reads.set(read[1], seen);
  }
  // Class names are only meaningful in a selector prelude, which is what `stack` records; a
  // prelude is captured on the way into a block, so pick them up there. Only the leading
  // compound counts as shipped: a descendant selector's tail names DOM the catalog styles,
  // not DOM it introduces — `.gmail-catalog .chip` ships `gmail-catalog`, not `chip`.
  if (stack.length === 0) return;
  for (const selector of (stack[stack.length - 1] ?? '').split(',')) {
    const leading = selector.trim().split(/[\s>+~]/, 1)[0] ?? '';
    for (const cls of leading.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      into.classes.add(cls[1]);
    }
  }
}

/** One catalog's styles, as the page will see them. */
export interface CatalogStyles {
  /** The package the artifact was packed from. */
  pkg: string;
  /** Absolute paths of every stylesheet the catalog brings onto the page. */
  files: string[];
  facts: StyleFacts;
  /**
   * The reads in the catalog's own stylesheets, when they are fewer than all of them: what the
   * unsatisfied-read rule checks. A design system's sheets read variables its components set
   * inline, which no stylesheet shows.
   */
  ownReads?: StyleFacts['reads'];
}

export type Finding =
  | {rule: 'unsatisfied-read'; pkg: string; name: string}
  | {rule: 'property-registration'; name: string; pkgs: string[]}
  | {rule: 'layer-order'; names: [string, string]; pkgs: [string, string]}
  | {rule: 'duplicate-class'; name: string; pkgs: string[]}
  | {rule: 'duplicate-keyframes'; name: string; pkgs: string[]}
  | {rule: 'duplicate-font-face'; name: string; pkgs: string[]};

/**
 * Every stylesheet a catalog artifact brings onto the page (task-11.5 decision 12): each CSS file
 * its descriptor lists — the catalog's own, and its design system's, which Stellify packed beside
 * them (github-catalog's Primer sheets among them) — read from the artifact's directory. Its own
 * are those outside `node_modules/`, or under its own package's name there, where Stellify files
 * a package packed from an installed copy.
 */
export function readArtifactStyles(pkg: string, artifactDir: string): CatalogStyles {
  const descriptor = JSON.parse(readFileSync(join(artifactDir, 'artifact.json'), 'utf8')) as {
    files: Record<string, string>;
    package: {name: string};
  };
  const sheets = Object.keys(descriptor.files)
    .filter(file => file.endsWith('.css'))
    .sort();
  const own = (file: string) =>
    !file.startsWith('node_modules/') ||
    file.startsWith(`node_modules/${descriptor.package.name}/`);
  const facts = emptyFacts();
  const ownFacts = emptyFacts();
  for (const sheet of sheets) {
    const css = readFileSync(join(artifactDir, sheet), 'utf8');
    analyzeCss(css, facts);
    if (own(sheet)) analyzeCss(css, ownFacts);
  }
  const files = sheets.map(sheet => join(artifactDir, sheet));
  return {pkg, files, facts, ownReads: ownFacts.reads};
}

/** Custom properties more than one catalog defines — the set worth proving stays scoped. */
export function sharedDefinitions(catalogs: CatalogStyles[]): string[] {
  const owners = new Map<string, Set<string>>();
  for (const catalog of catalogs) {
    for (const name of catalog.facts.definitions.keys()) {
      (owners.get(name) ?? owners.set(name, new Set()).get(name)!).add(catalog.pkg);
    }
  }
  return [...owners]
    .filter(([, pkgs]) => pkgs.size > 1)
    .map(([name]) => name)
    .sort();
}

export function findCollisions(catalogs: CatalogStyles[]): Finding[] {
  const findings: Finding[] = [];

  for (const catalog of catalogs) {
    // A bare read of a variable the catalog never defines inherits whatever a neighbour set:
    // the catalog renders correctly only by accident of what else is installed. Only the
    // catalog's own sheets are held to it; any sheet it brings may satisfy the read.
    for (const [name, seen] of catalog.ownReads ?? catalog.facts.reads) {
      if (seen.bare > 0 && !catalog.facts.definitions.has(name)) {
        findings.push({rule: 'unsatisfied-read', pkg: catalog.pkg, name});
      }
    }
  }

  findings.push(...duplicates(catalogs, 'classes', 'duplicate-class'));
  findings.push(...duplicates(catalogs, 'keyframes', 'duplicate-keyframes'));
  // An `@font-face` rule has no selector to scope it: every family it declares is the page's, so
  // a family two catalogs both declare escapes by nature, and the last to load draws the other's text.
  findings.push(...duplicates(catalogs, 'fontFaces', 'duplicate-font-face'));
  findings.push(...registrationsThatDiffer(catalogs), ...layersInOppositeOrder(catalogs));
  return findings;
}

/**
 * An `@property` name registers once for the whole page, the last registration in document order
 * winning: a name two catalogs register with a syntax, an inheritance or an initial value that
 * differs changes one catalog's result by the other's. The same registration shared is no change.
 */
function registrationsThatDiffer(catalogs: CatalogStyles[]): Finding[] {
  const owners = new Map<string, Array<[string, PropertyRegistration]>>();
  for (const catalog of catalogs) {
    for (const [name, registration] of catalog.facts.properties) {
      owners.set(name, [...(owners.get(name) ?? []), [catalog.pkg, registration]]);
    }
  }
  const same = (a: PropertyRegistration, b: PropertyRegistration) =>
    a.syntax === b.syntax && a.inherits === b.inherits && a.initialValue === b.initialValue;
  return [...owners]
    .filter(([, registered]) => registered.some(([, r]) => !same(r, registered[0]![1])))
    .map(([name, registered]) => ({
      rule: 'property-registration',
      name,
      pkgs: registered.map(([pkg]) => pkg),
    }));
}

/**
 * Layers are ordered for the whole page by where each is first established: two layers two
 * catalogs both establish, in opposite orders, are ordered by whichever loads first, and the
 * other's cascade turns over. Only layers under one parent are ordered against each other.
 */
function layersInOppositeOrder(catalogs: CatalogStyles[]): Finding[] {
  const parent = (name: string) => name.slice(0, Math.max(0, name.lastIndexOf('.')));
  const findings: Finding[] = [];
  catalogs.forEach((a, i) => {
    for (const b of catalogs.slice(i + 1)) {
      const shared = a.facts.layers.filter(name => b.facts.layers.includes(name));
      shared.forEach((x, j) => {
        for (const y of shared.slice(j + 1)) {
          if (parent(x) !== parent(y)) continue;
          if (b.facts.layers.indexOf(x) > b.facts.layers.indexOf(y)) {
            findings.push({rule: 'layer-order', names: [x, y], pkgs: [a.pkg, b.pkg]});
          }
        }
      });
    }
  });
  return findings;
}

function duplicates(
  catalogs: CatalogStyles[],
  key: 'classes' | 'keyframes' | 'fontFaces',
  rule: 'duplicate-class' | 'duplicate-keyframes' | 'duplicate-font-face',
): Finding[] {
  const owners = new Map<string, string[]>();
  for (const catalog of catalogs) {
    for (const name of catalog.facts[key]) {
      owners.set(name, [...(owners.get(name) ?? []), catalog.pkg]);
    }
  }
  return [...owners]
    .filter(([, pkgs]) => pkgs.length > 1)
    .map(([name, pkgs]) => ({rule, name, pkgs}) as Finding);
}
