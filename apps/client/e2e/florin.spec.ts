/**
 * Florin on the replay suite (task-23.2 decision 20): the exchange rates app's catalog, custom
 * elements made in Angular on Spartan UI, packed into the registry snapshot and painted twice on
 * one canvas — US dollars to euros and pounds to yen. The converter's result is computed in the
 * renderer as an amount is typed; the select's list opens beside its trigger, inside the build's
 * frame, in the top layer; each fragment opens its own.
 */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test, expect, type Locator, type Page} from '@playwright/test';
import {REGISTRY_SNAPSHOT_DIR} from '@a2uiverse/registry-snapshot';

const RATES_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/rates/rates-catalog/catalogs/v1.0/catalog.json';

/** The build the snapshot's table names for Florin's catalog. */
const BUILD = (
  JSON.parse(readFileSync(join(REGISTRY_SNAPSHOT_DIR, 'catalogs.json'), 'utf8')) as {
    catalogId: string;
    artifact?: string;
  }[]
).find(row => row.catalogId === RATES_CATALOG_ID)!.artifact!;

/** The build's tag for an element the catalog gives `given`: the first four bytes of its digest. */
const tag = (given: string) =>
  `${given}-${Buffer.from(BUILD.slice('sha256-'.length), 'base64url').subarray(0, 4).toString('hex')}`;

async function replay(page: Page): Promise<Locator[]> {
  await page.goto('/?beat=florin&instant');
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  const frames = page
    .getByTestId('canvas-stage-content')
    .locator(`[data-catalog-build="${BUILD}"]`);
  await expect(frames).toHaveCount(2);
  await expect(frames.first().locator(tag('florin-item'))).toHaveCount(7);
  return [frames.nth(0), frames.nth(1)];
}

/** The converter's result, the large figure. */
const result = (frame: Locator) => frame.locator(`${tag('florin-text')} p.text-3xl`);

test('the converter is drawn in its build, each element under its build’s tag', async ({page}) => {
  const [dollars] = await replay(page);
  await expect(dollars.locator(tag('florin-card'))).toHaveCount(1);
  await expect(dollars.locator('[data-slot=card-title]')).toHaveText('USD to EUR');
  await expect(dollars.locator(tag('florin-select'))).toHaveCount(2);
  await expect(page.locator('florin-card, florin-select')).toHaveCount(0);
});

test('the result recomputes in the renderer as an amount is typed', async ({page}) => {
  const [dollars, pounds] = await replay(page);
  await expect(result(dollars)).toHaveText('€92.16');
  await dollars.locator(`${tag('florin-number-field')} input`).fill('250');
  await expect(result(dollars)).toHaveText('€230.39');
  // The other fragment keeps its own amount.
  await expect(result(pounds)).toHaveText('¥20,871.00');
});

test('the select opens with its list inside the frame, in the top layer', async ({page}) => {
  const [dollars] = await replay(page);
  await dollars
    .locator(`${tag('florin-select')} [data-slot=select-trigger]`)
    .first()
    .click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  await expect(list.getByRole('option', {name: /KRW/})).toBeVisible();
  // The overlay the list sits in follows its trigger in the DOM, inside the fragment's frame.
  await expect(dollars.getByRole('listbox')).toHaveCount(1);
  expect(await list.evaluate(el => el.closest(':popover-open') !== null)).toBe(true);
  expect(
    await page.locator('body > .cdk-overlay-container').evaluate(el => el.childElementCount),
  ).toBe(0);
});

test('two Florin fragments each open their own select', async ({page}) => {
  const [dollars, pounds] = await replay(page);
  await pounds
    .locator(`${tag('florin-select')} [data-slot=select-trigger]`)
    .last()
    .click();
  await expect(pounds.getByRole('listbox')).toBeVisible();
  await expect(dollars.getByRole('listbox')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(pounds.getByRole('listbox')).toHaveCount(0);
  await dollars
    .locator(`${tag('florin-select')} [data-slot=select-trigger]`)
    .first()
    .click();
  await expect(dollars.getByRole('listbox')).toBeVisible();
  await expect(pounds.getByRole('listbox')).toHaveCount(0);
});

// Tailwind's `@layer theme` writes its variables on `:root` and `:host`, which the client's
// stylesheet loader lands on the build's frame (task-23.8 decision 1): the card's spacing, a `calc`
// over `--spacing`, and its text size, `--text-sm`.
test('Florin’s look reaches its frame: the card’s spacing and its text size', async ({page}) => {
  const [dollars] = await replay(page);
  const card = dollars.locator('[data-slot=card]');
  const style = await card.evaluate(el => {
    const computed = getComputedStyle(el);
    return {padding: computed.paddingTop, size: computed.fontSize};
  });
  expect(style).toEqual({padding: '16px', size: '14px'});
});

// Spartan UI's dark theme is written on `:root.dark`, which the loader reads as the frame carrying
// `dark` (task-23.8 decision 5); Florin marks its frame while the operating system is dark
// (task-23.8 decision 9). The page itself is never marked.
test('in dark mode Florin marks its frame, and its card and list take the dark theme', async ({
  page,
}) => {
  await page.emulateMedia({colorScheme: 'dark'});
  const [dollars, pounds] = await replay(page);
  await expect(dollars).toHaveClass(/(^|\s)dark(\s|$)/);
  await expect(pounds).toHaveClass(/(^|\s)dark(\s|$)/);
  await expect(page.locator('html')).not.toHaveClass(/(^|\s)dark(\s|$)/);
  await expect(page.locator('.florin.dark')).toHaveCount(0);

  const card = dollars.locator('[data-slot=card]');
  await expect(card).toHaveCSS('background-color', 'oklch(0.205 0 0)');
  await expect(card).toHaveCSS('color', 'oklch(0.985 0 0)');

  await dollars
    .locator(`${tag('florin-select')} [data-slot=select-trigger]`)
    .first()
    .click();
  await expect(dollars.locator('hlm-select-content')).toHaveCSS(
    'background-color',
    'oklch(0.205 0 0)',
  );
  await page.keyboard.press('Escape');

  // The setting turns light: the mark comes off and the light theme is back.
  await page.emulateMedia({colorScheme: 'light'});
  await expect(dollars).not.toHaveClass(/(^|\s)dark(\s|$)/);
  await expect(card).toHaveCSS('background-color', 'oklch(1 0 0)');
});
