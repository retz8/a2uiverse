/**
 * The build's tags (task-23.1 decisions 1, 2, 4, 6, 9): each own entry defined under its given tag
 * and eight hex characters of the build's digest, that tag written on the entry; an entry the host
 * lends and an entry drawn in React left as they are; two builds of one catalog, and two catalogs
 * giving one tag, defined apart; each fault failing the build with its reason, nothing defined and
 * no entry changed.
 */
import {describe, expect, it} from 'vitest';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {buildTag, digestPrefix, isValidCustomElementName, registerBuildTags} from './buildTags';

/** An artifact id whose digest starts with the four bytes `hex` names. */
function artifactId(hex: string): string {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 4; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const base64 = btoa(String.fromCharCode(...bytes));
  return `sha256-${base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

/** A fresh element class each call: one evaluation of a catalog's module. */
const elementClass = () => class extends HTMLElement {};

interface Entry {
  name: string;
  tagName?: string;
  element?: CustomElementConstructor;
  render?: unknown;
}

/** A catalog's entries by name, as `CATALOG.components` holds them. */
const catalogOf = (...entries: Entry[]) => ({
  components: new Map<string, unknown>(entries.map(entry => [entry.name, entry])),
});

/** A tag no other test gives, so each starts on an empty slice of the page's one registry. */
let count = 0;
const freshTag = (stem: string) => `${stem}-${++count}`;

describe('naming the build’s tag (decision 1)', () => {
  it('reads the first four bytes of the digest as eight lowercase hex characters', () => {
    expect(digestPrefix(artifactId('3fa9c21e'))).toBe('3fa9c21e');
    expect(digestPrefix('sha256-2tgChpLp5Z52-U4uj-EN4izA6yBvFcyAZZDCEm6Q08A')).toBe('dad80286');
    expect(buildTag('fx-rate-card', artifactId('3fa9c21e'))).toBe('fx-rate-card-3fa9c21e');
  });

  it('refuses an artifact id that carries no digest', () => {
    expect(() => digestPrefix('sha256-demo')).toThrow(
      'the artifact id sha256-demo carries no digest',
    );
  });

  it('holds a name to the HTML Standard’s rule for a custom element', () => {
    for (const name of ['fx-card', 'a-', 'x-ü-1', 'my.card-2'])
      expect(isValidCustomElementName(name)).toBe(true);
    for (const name of [
      'card',
      'Fx-card',
      'fx-Card',
      '1x-card',
      '-x',
      'font-face',
      'fx card',
      'x-/',
    ])
      expect(isValidCustomElementName(name)).toBe(false);
  });
});

describe('defining a build’s own entries', () => {
  it('defines each under the build’s tag and writes that tag on the entry (decisions 1, 4)', () => {
    const build = artifactId('0a0b0c01');
    const [card, list] = [freshTag('fx-card'), freshTag('fx-list')];
    const Card = elementClass();
    const List = elementClass();
    const catalog = catalogOf(
      {name: 'Card', tagName: card, element: Card},
      {name: 'List', tagName: list, element: List},
    );
    registerBuildTags(catalog, build);
    expect(customElements.get(`${card}-0a0b0c01`)).toBe(Card);
    expect(customElements.get(`${list}-0a0b0c01`)).toBe(List);
    expect(customElements.get(card)).toBeUndefined();
    expect((catalog.components.get('Card') as Entry).tagName).toBe(`${card}-0a0b0c01`);
    expect((catalog.components.get('List') as Entry).tagName).toBe(`${list}-0a0b0c01`);
  });

  it('leaves an entry the host lends and an entry drawn in React as they are (decision 2)', () => {
    const text = basicCatalog.components.get('Text') as Entry;
    const given = text.tagName;
    const react = {name: 'Label', render: () => null};
    const catalog = catalogOf(text, react);
    registerBuildTags(catalog, artifactId('0a0b0c02'));
    expect(text.tagName).toBe(given);
    expect(catalog.components.get('Label')).toEqual({name: 'Label', render: react.render});
    expect(customElements.get(`${given!}-0a0b0c02`)).toBeUndefined();
  });

  it('reads no digest for a build with no own entry', () => {
    const text = basicCatalog.components.get('Text') as Entry;
    expect(() => registerBuildTags(catalogOf(text), 'sha256-demo')).not.toThrow();
  });

  it('defines two builds of one catalog apart, each module’s classes under its own tag', () => {
    const tag = freshTag('fx-badge');
    const First = elementClass();
    const Second = elementClass();
    registerBuildTags(
      catalogOf({name: 'Badge', tagName: tag, element: First}),
      artifactId('11111111'),
    );
    registerBuildTags(
      catalogOf({name: 'Badge', tagName: tag, element: Second}),
      artifactId('22222222'),
    );
    expect(customElements.get(`${tag}-11111111`)).toBe(First);
    expect(customElements.get(`${tag}-22222222`)).toBe(Second);
  });

  it('defines one class shared by two entries under one given tag once', () => {
    const tag = freshTag('fx-cell');
    const Cell = elementClass();
    const catalog = catalogOf(
      {name: 'Cell', tagName: tag, element: Cell},
      {name: 'HeaderCell', tagName: tag, element: Cell},
    );
    registerBuildTags(catalog, artifactId('0a0b0c03'));
    expect(customElements.get(`${tag}-0a0b0c03`)).toBe(Cell);
    expect((catalog.components.get('HeaderCell') as Entry).tagName).toBe(`${tag}-0a0b0c03`);
  });
});

describe('a build whose own entries are at fault (decision 9)', () => {
  /** Expects the build to fail with each of `reasons`, nothing defined and no entry changed. */
  function expectFailed(entries: Entry[], build: string, reasons: string[]) {
    const given = entries.map(entry => entry.tagName);
    const defined = entries.map(entry => entry.element && customElements.getName(entry.element));
    let thrown: unknown;
    try {
      registerBuildTags(catalogOf(...entries), build);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(Error);
    const message = (thrown as Error).message;
    expect(message).toMatch(/^the catalog's own elements cannot be defined: /);
    for (const reason of reasons) expect(message).toContain(reason);
    expect(entries.map(entry => entry.tagName)).toEqual(given);
    expect(entries.map(entry => entry.element && customElements.getName(entry.element))).toEqual(
      defined,
    );
    const prefix = digestPrefix(build);
    for (const entry of entries)
      expect(customElements.get(`${entry.tagName!}-${prefix}`)).not.toBe(entry.element);
  }

  it('fails a class already defined: a catalog that defines its own entry’s element (decision 6)', () => {
    const tag = freshTag('fx-self');
    const Self = elementClass();
    customElements.define(tag, Self);
    const Other = elementClass();
    const other = freshTag('fx-other');
    expectFailed(
      [
        {name: 'Self', tagName: tag, element: Self},
        {name: 'Other', tagName: other, element: Other},
      ],
      artifactId('0a0b0d01'),
      [`Self: its class is already defined, as "${tag}"`],
    );
    expect(customElements.get(`${other}-0a0b0d01`)).toBeUndefined();
  });

  it('fails a build’s tag already taken', () => {
    const tag = freshTag('fx-taken');
    customElements.define(`${tag}-0a0b0d02`, elementClass());
    expectFailed([{name: 'Taken', tagName: tag, element: elementClass()}], artifactId('0a0b0d02'), [
      `Taken: the build's tag "${tag}-0a0b0d02" is already taken`,
    ]);
  });

  it('fails two classes giving one tag', () => {
    const tag = freshTag('fx-twice');
    expectFailed(
      [
        {name: 'One', tagName: tag, element: elementClass()},
        {name: 'Two', tagName: tag, element: elementClass()},
      ],
      artifactId('0a0b0d03'),
      [`One, Two: two classes give the tag "${tag}"`],
    );
  });

  it('fails one class under two different given tags', () => {
    const Shared = elementClass();
    const [a, b] = [freshTag('fx-a'), freshTag('fx-b')];
    expectFailed(
      [
        {name: 'A', tagName: a, element: Shared},
        {name: 'B', tagName: b, element: Shared},
      ],
      artifactId('0a0b0d04'),
      [`A, B: one class is given two tags, "${a}" and "${b}"`],
    );
  });

  it('fails a given tag that is not a valid custom element name by itself', () => {
    expectFailed(
      [{name: 'Card', tagName: 'Card', element: elementClass()}],
      artifactId('0a0b0d05'),
      ['Card: "Card" is not a valid custom element name'],
    );
  });

  it('fails an entry the client cannot write the build’s tag on, putting back what it wrote', () => {
    const open = {name: 'Open', tagName: freshTag('fx-open'), element: elementClass()};
    const frozen = Object.freeze({
      name: 'Frozen',
      tagName: freshTag('fx-frozen'),
      element: elementClass(),
    });
    expectFailed([open, frozen], artifactId('0a0b0d06'), [
      "Frozen: the client cannot write the build's tag on the entry",
    ]);
  });

  it('lists every fault in one reason', () => {
    const tag = freshTag('fx-many');
    expectFailed(
      [
        {name: 'One', tagName: tag, element: elementClass()},
        {name: 'Two', tagName: tag, element: elementClass()},
        {name: 'Bad', tagName: 'bad', element: elementClass()},
      ],
      artifactId('0a0b0d07'),
      [
        `One, Two: two classes give the tag "${tag}"`,
        'Bad: "bad" is not a valid custom element name',
      ],
    );
  });
});
