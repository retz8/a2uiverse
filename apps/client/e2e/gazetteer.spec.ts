/**
 * Gazetteer on the replay suite (task-23.4 decision 18): the places to see app's catalog, custom
 * elements made in Vue, each drawing in its own shadow root, packed into the registry snapshot and
 * painted beside Redletter and Florin on one canvas. A place's name opens its Wikipedia page with
 * no request; "More places" is a press sent to the orchestrator, here answered by the test with
 * Gazetteer's own answer; the ink follows the operating system's setting; and a merged view's cell
 * lands on the place it names inside Gazetteer's fragment. The test answers every request to
 * Wikimedia itself, so no test reaches it.
 */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test, expect, type Locator, type Page, type Route} from '@playwright/test';
import {REGISTRY_SNAPSHOT_DIR} from '@a2uiverse/registry-snapshot';
import {GAZETTEER_MORE} from '../src/beats/gazetteerScreens';

const PLACES_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/places/places-catalog/catalogs/v1.0/catalog.json';
const HOLIDAYS_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/holidays/holidays-catalog/catalogs/v1.0/catalog.json';
const RATES_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/rates/rates-catalog/catalogs/v1.0/catalog.json';

/** The surface Gazetteer's screen is painted on, as the beat's hub names it. */
const SURFACE = 'places:places-1';

/** Gazetteer's ink, and its quiet ink: light, and dark. */
const INK = {light: 'rgb(28, 27, 25)', dark: 'rgb(235, 232, 226)'};
const QUIET = {light: 'rgb(107, 102, 94)', dark: 'rgb(162, 157, 148)'};
/** Redletter's red, on each of its rows' dates. */
const REDLETTER_RED = 'rgb(179, 38, 30)';

/** A 2×2 PNG, every picture the page asks Wikimedia for. */
const PICTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==',
  'base64',
);

const TABLE = JSON.parse(readFileSync(join(REGISTRY_SNAPSHOT_DIR, 'catalogs.json'), 'utf8')) as {
  catalogId: string;
  artifact?: string;
}[];

/** The build the snapshot's table names for a catalog. */
const buildOf = (catalogId: string) => TABLE.find(row => row.catalogId === catalogId)!.artifact!;
const BUILD = buildOf(PLACES_CATALOG_ID);

/** The build's tag for an element the catalog gives `given`: the first four bytes of its digest. */
const tag = (given: string) =>
  `${given}-${Buffer.from(BUILD.slice('sha256-'.length), 'base64url').subarray(0, 4).toString('hex')}`;

/**
 * Every request the page makes to Wikimedia, answered here: a picture for each photo, and a page
 * for an article opened in a new tab. What was asked is kept.
 */
async function answerWikimedia(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.context().route(/^https:\/\/[^/]*\.(wikimedia|wikipedia)\.org\//, route => {
    asked.push(route.request().url());
    if (route.request().resourceType() === 'image') {
      return route.fulfill({status: 200, contentType: 'image/png', body: PICTURE});
    }
    return route.fulfill({status: 200, contentType: 'text/html', body: '<title>Wikipedia</title>'});
  });
  return asked;
}

async function replay(page: Page, beat = 'gazetteer'): Promise<Locator> {
  await page.goto(`/?beat=${beat}&instant`);
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  const frame = page.getByTestId('canvas-stage-content').locator(`[data-catalog-build="${BUILD}"]`);
  await expect(frame).toHaveCount(1);
  await expect(places(frame)).toHaveCount(8);
  return frame;
}

/** The rows of the places: the list's own children. */
const places = (frame: Locator) => frame.locator(`${tag('gazetteer-list')} > [role="listitem"]`);

test.beforeEach(async ({page}) => {
  await answerWikimedia(page);
});

test('Gazetteer is drawn in its look, each element in its own shadow root, nothing in the page', async ({
  page,
}) => {
  const frame = await replay(page);
  await expect(frame.getByRole('heading', {name: 'Kyoto'})).toBeVisible();
  await expect(frame.getByText('City in the Kansai region of Japan')).toBeVisible();
  await expect(places(frame).locator('a.name')).toHaveText([
    'Kyoto University',
    'Fushimi Inari-taisha',
    'Yasaka Shrine',
    'Doshisha University',
    'Ritsumeikan University',
    'Kiyomizu-dera',
    'Kinkaku-ji',
    'Nijō Castle',
  ]);
  const kiyomizu = places(frame).nth(5);
  await expect(kiyomizu.getByText('Buddhist temple in Kyoto, Japan')).toBeVisible();
  await expect(kiyomizu.locator('a.name')).toHaveCSS('color', INK.light);
  await expect(kiyomizu.locator('a.name')).toHaveCSS('font-family', /serif/);
  await expect(kiyomizu.locator('a.quiet')).toHaveCSS('color', QUIET.light);
  await expect(places(frame).nth(1)).toHaveCSS('border-top-style', 'solid');
  await expect(frame.getByRole('button', {name: 'More places'})).toBeVisible();
  await expect(
    frame.getByRole('link', {name: 'Text from Wikipedia, under CC BY-SA 4.0'}),
  ).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/');
  await expect(page.locator('gazetteer-stack, gazetteer-list')).toHaveCount(0);

  const where = await frame.evaluate(element => {
    const mine = (css: string) => css.includes('#1c1b19');
    const own = [...element.querySelectorAll('*')].filter(each => each.shadowRoot);
    return {
      shadows: own.length,
      open: own.every(each => each.shadowRoot!.mode === 'open'),
      styled: own.filter(each => each.shadowRoot!.querySelector('style')).length,
      head: [...document.head.querySelectorAll('style')].some(style =>
        mine(style.textContent ?? ''),
      ),
      adopted: document.adoptedStyleSheets.some(sheet =>
        mine([...sheet.cssRules].map(rule => rule.cssText).join('\n')),
      ),
    };
  });
  expect(where.shadows).toBeGreaterThan(50);
  expect(where.open).toBe(true);
  expect(where.styled).toBe(where.shadows);
  expect(where.head).toBe(false);
  expect(where.adopted).toBe(false);
});

test('a place with a photo shows it with its credit, and one without is drawn without', async ({
  page,
}) => {
  const asked = await answerWikimedia(page);
  const frame = await replay(page);
  const kiyomizu = places(frame).nth(5);
  const photo = kiyomizu.locator('img');
  await expect(photo).toBeVisible();
  // Its name, beside it, says what it shows.
  await expect(photo).toHaveAttribute('alt', '');
  await expect.poll(() => photo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(2);
  await expect(photo).toHaveCSS('width', '72px');
  const credit = kiyomizu.getByRole('link', {name: 'Photo: Jordy Meow, CC BY-SA 3.0'});
  await expect(credit).toHaveAttribute(
    'href',
    'https://commons.wikimedia.org/wiki/File:Kiyomizu.jpg',
  );
  await expect(credit).toHaveAttribute('target', '_blank');
  expect(asked.some(url => url.includes('/250px-Kiyomizu.jpg'))).toBe(true);

  const ritsumeikan = places(frame).nth(4);
  await expect(ritsumeikan.locator('a.name')).toHaveText('Ritsumeikan University');
  await expect(ritsumeikan.locator('img')).toHaveCount(0);
  await expect(ritsumeikan.locator('a.quiet')).toHaveCount(0);
  // The name starts where a photo would end on the rows that have one: no empty box before it.
  const left = (row: Locator) =>
    row.locator('a.name').evaluate(name => Math.round(name.getBoundingClientRect().left));
  expect(await left(ritsumeikan)).toBeLessThan(await left(kiyomizu));
});

test('a place’s name opens its Wikipedia page in a new tab, sending nothing to the agent', async ({
  page,
}) => {
  const frame = await replay(page);
  const sent: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST') sent.push(request.url());
  });
  const name = places(frame).nth(5).getByRole('link', {name: 'Kiyomizu-dera'});
  await expect(name).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Kiyomizu-dera');
  await expect(name).toHaveAttribute('target', '_blank');
  const [tab] = await Promise.all([page.context().waitForEvent('page'), name.click()]);
  await expect.poll(() => tab.url()).toBe('https://en.wikipedia.org/wiki/Kiyomizu-dera');
  await tab.close();
  expect(sent).toEqual([]);
});

/**
 * The orchestrator's card and its stream, answered by the test: the press is read off the request
 * and answered with Gazetteer's own answer to More places, as the hub relays it.
 */
async function answerPress(page: Page): Promise<{press: Promise<Record<string, unknown>>}> {
  let resolve!: (press: Record<string, unknown>) => void;
  const press = new Promise<Record<string, unknown>>(done => (resolve = done));
  await page.route('**/.well-known/agent-card.json', route =>
    route.fulfill({
      json: {
        name: 'A2UIVerse',
        description: 'The orchestrator, as the test stands in for it.',
        version: '0.0.0',
        supportedInterfaces: [
          {
            url: new URL('/a2a', route.request().url()).href,
            protocolBinding: 'JSONRPC',
            protocolVersion: '1.0',
          },
        ],
        capabilities: {streaming: true},
        defaultInputModes: ['text/plain'],
        defaultOutputModes: ['text/plain'],
        skills: [],
      },
    }),
  );
  await page.route('**/a2a', async (route: Route) => {
    const request = route.request().postDataJSON() as {
      id: number;
      params: {message: {contextId?: string; parts: {data?: Record<string, unknown>}[]}};
    };
    const action = request.params.message.parts.find(part => part.data?.['action'])?.data?.[
      'action'
    ] as Record<string, unknown>;
    resolve(action);
    const contextId = request.params.message.contextId || 'ctx-gazetteer-press';
    const taskId = 'task-gazetteer-press';
    const event = (result: Record<string, unknown>) =>
      `data: ${JSON.stringify({jsonrpc: '2.0', id: request.id, result})}\n\n`;
    const messages = GAZETTEER_MORE.map(({path, value}) => ({
      version: '1.0',
      updateDataModel: {surfaceId: SURFACE, path, value},
    }));
    const body = [
      event({task: {id: taskId, contextId, status: {state: 'TASK_STATE_WORKING'}}}),
      event({
        statusUpdate: {
          taskId,
          contextId,
          status: {
            state: 'TASK_STATE_WORKING',
            message: {
              messageId: 'gazetteer-more',
              role: 'ROLE_AGENT',
              parts: messages.map(data => ({data, mediaType: 'application/a2ui+json'})),
            },
          },
          metadata: {a2uiverse: {source: 'places', role: 'fragment'}},
        },
      }),
      event({statusUpdate: {taskId, contextId, status: {state: 'TASK_STATE_COMPLETED'}}}),
    ].join('');
    await route.fulfill({status: 200, headers: {'content-type': 'text/event-stream'}, body});
  });
  return {press};
}

test('More places sends the press, and the answer is drawn in place', async ({page}) => {
  const frame = await replay(page);
  const {press} = await answerPress(page);
  const firstRow = await places(frame).first().elementHandle();
  await frame.getByRole('button', {name: 'More places'}).click();
  const action = await press;
  expect(action['name']).toBe('more-places');
  expect(action['context']).toEqual({
    category: 'Tourist attractions in Kyoto',
    latitude: 35.01161,
    longitude: 135.76811,
    offset: 8,
  });
  await expect(places(frame)).toHaveCount(16);
  await expect(places(frame).nth(8).locator('a.name')).toHaveText('Heian Palace');
  await expect(places(frame).first().locator('a.name')).toHaveText('Kyoto University');
  // Drawn in place: the first row is the element first drawn.
  expect(await firstRow!.evaluate(row => row.isConnected)).toBe(true);
  // No more places follow: the button is gone.
  await expect(frame.getByRole('button', {name: 'More places'})).toHaveCount(0);
});

test('with the operating system dark, the ink and the background follow, and come back', async ({
  page,
}) => {
  await page.emulateMedia({colorScheme: 'dark'});
  const frame = await replay(page);
  const canvas = page.getByTestId('canvas-stage-content');
  const background = () =>
    canvas.evaluate(element => {
      for (let node: Element | null = element; node; node = node.parentElement) {
        const color = getComputedStyle(node).backgroundColor;
        if (color !== 'rgba(0, 0, 0, 0)') return color;
      }
      return getComputedStyle(document.body).backgroundColor;
    });
  const dark = await background();
  const kiyomizu = places(frame).nth(5);
  await expect(kiyomizu.locator('a.name')).toHaveCSS('color', INK.dark);
  await expect(kiyomizu.locator('a.quiet')).toHaveCSS('color', QUIET.dark);
  await expect(frame).not.toHaveClass(/(^|\s)dark(\s|$)/);

  await page.emulateMedia({colorScheme: 'light'});
  await expect(kiyomizu.locator('a.name')).toHaveCSS('color', INK.light);
  await expect(kiyomizu.locator('a.quiet')).toHaveCSS('color', QUIET.light);
  expect(await background()).not.toBe(dark);
});

test('Gazetteer, Redletter and Florin on one page are each drawn in their own look', async ({
  page,
}) => {
  const frame = await replay(page);
  const content = page.getByTestId('canvas-stage-content');
  const redletter = content.locator(`[data-catalog-build="${buildOf(HOLIDAYS_CATALOG_ID)}"]`);
  const florin = content.locator(`[data-catalog-build="${buildOf(RATES_CATALOG_ID)}"]`);
  await expect(redletter).toHaveCount(1);
  await expect(florin).toHaveCount(1);
  await expect(redletter.locator('.mark').first()).toHaveCSS('color', REDLETTER_RED);
  await expect(florin.locator('[data-slot=card-title]')).toHaveText('USD to EUR');
  await expect(florin.locator('[data-slot=card]')).toHaveCSS('padding-top', '16px');
  await expect(places(frame).first().locator('a.name')).toHaveCSS('color', INK.light);
  // None reaches into another: Gazetteer's elements are in no other frame, and theirs in none of
  // Gazetteer's.
  await expect(redletter.locator(tag('gazetteer-list'))).toHaveCount(0);
  await expect(florin.locator(tag('gazetteer-list'))).toHaveCount(0);
  await expect(frame.locator('.mark, [data-slot=card]')).toHaveCount(0);
});

test('the client’s navigation finds a Gazetteer place by its data path and lands on it', async ({
  page,
}) => {
  const frame = await replay(page, 'gazetteer-merge');
  const view = page.locator('[data-shell-content][data-surface="shell:synthesis"]');
  const cell = view
    .locator('tbody tr', {hasText: 'Kiyomizu-dera'})
    .locator('td:nth-child(1) [role="button"], td:nth-child(1) button')
    .first();
  await cell.click();
  // Focus waits for the scroll to end: the landing is polled for, on the name of Kiyomizu-dera.
  const landed = places(frame).nth(5).locator(tag('gazetteer-link')).first();
  await expect(landed.locator('a.name')).toHaveText('Kiyomizu-dera');
  await expect.poll(() => landed.evaluate(link => link === document.activeElement)).toBe(true);
  await expect(landed).toHaveAttribute('tabindex', '-1');
});
