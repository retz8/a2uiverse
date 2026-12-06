/**
 * The build's tags (task-23.1): a catalog gives each of its own entries an element class and a tag
 * name and defines nothing; the client defines each under a tag name of the build's own when it
 * loads the build, so two builds of one catalog, and two catalogs giving one tag, never collide on
 * the page's one custom element registry.
 *
 * The build's tag is the given tag, a hyphen and the first eight characters of the build's digest
 * in lowercase hex (decision 1), written on the entry (decision 4), so whatever makes the entry's
 * element — `@a2ui/react`, or a container of the catalog — makes it by the build's tag. An own entry
 * is one that carries an element class and a tag name and whose class the host does not lend: an
 * entry the host lends keeps its tag, and an entry drawn in React is left untouched (decision 2).
 *
 * Every own entry is checked before any is defined, and any fault fails the whole build with
 * nothing defined, the reason listing every fault by the entry's name (decision 9).
 */
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';

/** An entry that carries an element class and a tag name: one the universal contract draws. */
interface ElementEntry {
  tagName: string;
  element: CustomElementConstructor;
}

const carriesElement = (impl: unknown): impl is ElementEntry =>
  typeof impl === 'object' &&
  impl !== null &&
  typeof (impl as {tagName?: unknown}).tagName === 'string' &&
  typeof (impl as {element?: unknown}).element === 'function';

/** The element classes the host lends: one per entry of its basic catalog. */
const LENT: ReadonlySet<unknown> = new Set(
  [...basicCatalog.components.values()].flatMap(impl =>
    carriesElement(impl) ? [impl.element] : [],
  ),
);

/** The eight names the HTML Standard reserves from custom elements. */
const RESERVED = new Set([
  'annotation-xml',
  'color-profile',
  'font-face',
  'font-face-src',
  'font-face-uri',
  'font-face-format',
  'font-face-name',
  'missing-glyph',
]);

/**
 * A valid custom element name, as the HTML Standard has it: a valid element local name — no ASCII
 * whitespace, NULL, `/` or `>` — that starts with a lowercase ASCII letter, holds no uppercase
 * ASCII letter, holds a hyphen and is none of the reserved names.
 */
export function isValidCustomElementName(name: string): boolean {
  return /^[a-z][^\t\n\f\r \0/>A-Z]*$/.test(name) && name.includes('-') && !RESERVED.has(name);
}

/** The first eight characters of a build's digest in lowercase hex, from its artifact id. */
export function digestPrefix(artifactId: string): string {
  const digest = /^sha256-([A-Za-z0-9_-]{43})$/.exec(artifactId)?.[1];
  if (digest === undefined) throw new Error(`the artifact id ${artifactId} carries no digest`);
  const bytes = atob(digest.slice(0, 8).replace(/-/g, '+').replace(/_/g, '/'));
  return [...bytes.slice(0, 4)].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}

/** The tag an own entry's element is defined under in the build `artifactId`. */
export const buildTag = (given: string, artifactId: string) =>
  `${given}-${digestPrefix(artifactId)}`;

/**
 * Defines each own entry of `catalog` under the build's tag and writes that tag on the entry; the
 * last step of the build's load. Throws, with nothing defined and no entry changed, when any own
 * entry is at fault.
 */
export function registerBuildTags(
  catalog: {readonly components: ReadonlyMap<string, unknown>},
  artifactId: string,
): void {
  const own = [...catalog.components].filter(
    (pair): pair is [string, ElementEntry] => carriesElement(pair[1]) && !LENT.has(pair[1].element),
  );
  if (own.length === 0) return;
  const prefix = digestPrefix(artifactId);
  const faults: string[] = [];

  const tagsOfClass = new Map<CustomElementConstructor, Map<string, string[]>>();
  const classesOfTag = new Map<string, Map<CustomElementConstructor, string[]>>();
  for (const [name, {tagName, element}] of own) {
    const byTag = tagsOfClass.get(element) ?? new Map<string, string[]>();
    byTag.set(tagName, [...(byTag.get(tagName) ?? []), name]);
    tagsOfClass.set(element, byTag);
    const byClass = classesOfTag.get(tagName) ?? new Map<CustomElementConstructor, string[]>();
    byClass.set(element, [...(byClass.get(element) ?? []), name]);
    classesOfTag.set(tagName, byClass);
  }

  for (const [element, byTag] of tagsOfClass) {
    const names = [...byTag.values()].flat();
    const defined = customElements.getName(element);
    if (defined !== null)
      faults.push(`${names.join(', ')}: its class is already defined, as "${defined}"`);
    if (byTag.size > 1) {
      const tags = [...byTag.keys()].map(t => `"${t}"`).join(' and ');
      faults.push(`${names.join(', ')}: one class is given two tags, ${tags}`);
    }
  }
  for (const [tag, byClass] of classesOfTag) {
    const names = [...byClass.values()].flat();
    if (byClass.size > 1) faults.push(`${names.join(', ')}: two classes give the tag "${tag}"`);
    if (!isValidCustomElementName(tag)) {
      faults.push(`${names.join(', ')}: "${tag}" is not a valid custom element name`);
    } else if (customElements.get(`${tag}-${prefix}`) !== undefined) {
      faults.push(`${names.join(', ')}: the build's tag "${tag}-${prefix}" is already taken`);
    }
  }

  // Written before anything is defined, and put back on any fault.
  const written: ElementEntry[] = [];
  for (const [name, entry] of own) {
    if (written.includes(entry)) continue;
    const given = entry.tagName;
    try {
      entry.tagName = `${given}-${prefix}`;
    } catch {
      // A frozen entry, or a tag name it will not take: checked below.
    }
    if (entry.tagName === `${given}-${prefix}`) written.push(entry);
    else faults.push(`${name}: the client cannot write the build's tag on the entry`);
  }
  if (faults.length > 0) {
    for (const entry of written) entry.tagName = entry.tagName.slice(0, -prefix.length - 1);
    throw new Error(`the catalog's own elements cannot be defined: ${faults.join('; ')}`);
  }

  for (const [element, byTag] of tagsOfClass) {
    customElements.define(`${[...byTag.keys()][0]!}-${prefix}`, element);
  }
}
