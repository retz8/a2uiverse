/**
 * A surface that mixes catalogs (task-21.14 decisions 1 and 2, proof 14): the GitHub catalog's
 * surface holding a Shop A column, the basic catalog's components inside that column and beside
 * it. Each component is drawn in its own catalog's frame and style scope, so what its catalog sets
 * on it is what it has on a surface of its own catalog; an inherited value its catalog leaves
 * unset comes from what surrounds its frame, as a fragment's comes from the shell's page.
 */
import {test, expect, type Page} from '@playwright/test';

/** The properties of `STYLE` an element takes from its parent when nothing sets them. */
const INHERITED: ReadonlySet<string> = new Set([
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'text-transform',
]);

/** What a catalog's stylesheet sets on a component, layout aside. */
const STYLE = [
  'color',
  'background-color',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'text-transform',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border-top-width',
  'border-top-style',
  'border-top-color',
  'border-top-left-radius',
  'box-shadow',
] as const;

interface Part {
  words: string;
  alone: string;
  aloneWords?: string;
  button?: boolean;
}

/** Each part of the mixed surface, and the beat and words it has on a surface of its own. */
const PARTS: Part[] = [
  {words: 'GitHub text', alone: 'mixed-catalogs-github'},
  {words: 'GitHub button', alone: 'mixed-catalogs-github', button: true},
  {words: 'Shop A text', alone: 'mixed-catalogs-shop-a'},
  {words: 'Shop A button', alone: 'mixed-catalogs-shop-a', button: true},
  {words: 'Basic text', alone: 'mixed-catalogs-basic'},
  {words: 'Basic button', alone: 'mixed-catalogs-basic', button: true},
];

/**
 * The basic catalog's text inside the Shop A column: a component drawn as a web component inside
 * another catalog's web component, which no frame reaches, so it wears Shop A's tokens (finding 42).
 */
const NESTED: Part = {
  words: 'Basic text in Shop A',
  alone: 'mixed-catalogs-basic',
  aloneWords: 'Basic text',
};

async function open(page: Page, beat: string) {
  await page.goto(`/?beat=${beat}&instant`);
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  await page.mouse.move(0, 0);
}

type Style = Record<string, string>;

/**
 * A part's computed style — the words' own element, or the button that holds them — and the style
 * of what surrounds its catalog's frame, or the stage for a surface of its own catalog.
 */
async function styleOf(page: Page, words: string, button = false) {
  const element = page.getByText(words, {exact: true});
  await expect(element).toBeVisible();
  return element.evaluate(
    (node, {button, keys}) => {
      const read = (target: Element) => {
        const style = getComputedStyle(target);
        return Object.fromEntries(keys.map(key => [key, style.getPropertyValue(key)]));
      };
      const target = button ? (node.closest('button') ?? node) : node;
      // A surface in one catalog opens no frame: what surrounds it is the stage.
      const around =
        node.closest('[data-catalog-frame]')?.parentElement ?? node.closest('.canvas-stage')!;
      return {own: read(target), around: read(around)};
    },
    {button, keys: [...STYLE]},
  ) as Promise<{own: Style; around: Style}>;
}

/**
 * The properties where the part differs from itself alone for a cause other than inheritance: an
 * inherited property its catalog leaves unset — the same as its surroundings' alone — may take its
 * surroundings' value on the mixed surface instead.
 */
const unexplained = (
  mixed: {own: Style; around: Style},
  alone: {own: Style; around: Style},
): Record<string, {mixed: string; alone: string}> =>
  Object.fromEntries(
    STYLE.filter(key => {
      if (mixed.own[key] === alone.own[key]) return false;
      const inherited = INHERITED.has(key) && alone.own[key] === alone.around[key];
      return !(inherited && mixed.own[key] === mixed.around[key]);
    }).map(key => [key, {mixed: mixed.own[key]!, alone: alone.own[key]!}]),
  );

/** Each part's differences from itself alone that inheritance does not explain, by its words. */
async function differences(page: Page, parts: Part[]) {
  await open(page, 'mixed-catalogs');
  const mixed = [];
  for (const part of parts) mixed.push(await styleOf(page, part.words, part.button));
  const found: Record<string, ReturnType<typeof unexplained>> = {};
  for (const [index, part] of parts.entries()) {
    await open(page, part.alone);
    const alone = await styleOf(page, part.aloneWords ?? part.words, part.button);
    found[part.words] = unexplained(mixed[index]!, alone);
  }
  return found;
}

test('each component of a mixed surface looks as it does on a surface of its own catalog', async ({
  page,
}) => {
  const found = await differences(page, PARTS);
  expect(found).toEqual(Object.fromEntries(PARTS.map(part => [part.words, {}])));
});

// Expected to fail until a web component can frame a child of another catalog (finding 42).
test.fail(
  'a web component inside another catalog’s web component looks as it does alone',
  async ({page}) => {
    expect(await differences(page, [NESTED])).toEqual({[NESTED.words]: {}});
  },
);
