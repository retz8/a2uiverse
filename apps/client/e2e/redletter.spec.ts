/**
 * Redletter on the replay suite (task-23.3 decision 20): the public holidays app's catalog, custom
 * elements made in Svelte, each drawing in its own shadow root, packed into the registry snapshot
 * and painted beside Florin on one canvas. The year opens in the renderer; a country chosen is a
 * press sent to the orchestrator, here answered by the test with Redletter's own answer for
 * Germany; the ink follows the operating system's setting; and a merged view's cell lands on the
 * row it names inside Redletter's fragment.
 */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test, expect, type Locator, type Page, type Route} from '@playwright/test';
import {REGISTRY_SNAPSHOT_DIR} from '@a2uiverse/registry-snapshot';
import {REDLETTER_GERMANY} from '../src/beats/redletterScreens';

const HOLIDAYS_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/holidays/holidays-catalog/catalogs/v1.0/catalog.json';
const RATES_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/rates/rates-catalog/catalogs/v1.0/catalog.json';

/** The surface Redletter's screen is painted on, as the beat's hub names it. */
const SURFACE = 'holidays:holidays-1';

/** Redletter's red, on each row's date: light, and dark. */
const RED = {light: 'rgb(179, 38, 30)', dark: 'rgb(242, 120, 109)'};
/** Redletter's ink: light, and dark. */
const INK = {light: 'rgb(31, 28, 25)', dark: 'rgb(236, 231, 225)'};

const TABLE = JSON.parse(readFileSync(join(REGISTRY_SNAPSHOT_DIR, 'catalogs.json'), 'utf8')) as {
  catalogId: string;
  artifact?: string;
}[];

/** The build the snapshot's table names for a catalog. */
const buildOf = (catalogId: string) => TABLE.find(row => row.catalogId === catalogId)!.artifact!;
const BUILD = buildOf(HOLIDAYS_CATALOG_ID);

/** The build's tag for an element the catalog gives `given`: the first four bytes of its digest. */
const tag = (given: string) =>
  `${given}-${Buffer.from(BUILD.slice('sha256-'.length), 'base64url').subarray(0, 4).toString('hex')}`;

async function replay(page: Page, beat = 'redletter'): Promise<Locator> {
  await page.goto(`/?beat=${beat}&instant`);
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  const frame = page.getByTestId('canvas-stage-content').locator(`[data-catalog-build="${BUILD}"]`);
  await expect(frame).toHaveCount(1);
  await expect(
    frame
      .locator(`${tag('redletter-stack')} > ${tag('redletter-list')}`)
      .first()
      .locator(tag('redletter-item')),
  ).toHaveCount(4);
  return frame;
}

/** The rows of the days asked about: the first list, the root stack's own child. */
const days = (frame: Locator) =>
  frame
    .locator(`${tag('redletter-stack')} > ${tag('redletter-list')}`)
    .first()
    .locator(tag('redletter-item'));

test('Redletter is drawn in its look, each element in its own shadow root, nothing in the page', async ({
  page,
}) => {
  const frame = await replay(page);
  await expect(frame.getByRole('heading', {name: '29 April to 5 May 2027'})).toBeVisible();
  await expect(days(frame).locator('.mark')).toHaveText([
    'Thu 29 Apr',
    'Mon 3 May',
    'Tue 4 May',
    'Wed 5 May',
  ]);
  await expect(days(frame).first().locator('.title')).toHaveText('Shōwa Day');
  await expect(frame.getByText('16 public holidays in 2027')).toBeVisible();
  await expect(days(frame).first().locator('.mark')).toHaveCSS('color', RED.light);
  await expect(days(frame).first().locator('.title')).toHaveCSS('color', INK.light);
  await expect(days(frame).nth(1).locator('.item')).toHaveCSS('border-top-style', 'solid');
  await expect(page.locator('redletter-stack, redletter-item')).toHaveCount(0);

  const where = await frame.evaluate(element => {
    const mine = (css: string) => css.includes('#b3261e');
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
  expect(where.shadows).toBeGreaterThan(20);
  expect(where.open).toBe(true);
  expect(where.styled).toBe(where.shadows);
  expect(where.head).toBe(false);
  expect(where.adopted).toBe(false);
});

test('the disclosure opens the year’s rows with no request sent', async ({page}) => {
  const frame = await replay(page);
  const sent: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST') sent.push(request.url());
  });
  const year = frame.locator(tag('redletter-disclosure')).locator(tag('redletter-item'));
  await expect(year.first()).toBeHidden();
  await frame.getByText('16 public holidays in 2027').click();
  await expect(year).toHaveCount(16);
  await expect(year.first()).toBeVisible();
  await expect(year.first().locator('.title')).toHaveText("New Year's Day");
  expect(sent).toEqual([]);
});

/**
 * The orchestrator's card and its stream, answered by the test: the press is read off the request
 * and answered with Redletter's own answer for Germany, as the hub relays it.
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
    const contextId = request.params.message.contextId || 'ctx-redletter-press';
    const taskId = 'task-redletter-press';
    const event = (result: Record<string, unknown>) =>
      `data: ${JSON.stringify({jsonrpc: '2.0', id: request.id, result})}\n\n`;
    const messages = (['choice', 'days', 'none', 'year'] as const).map(key => ({
      version: '1.0',
      updateDataModel: {surfaceId: SURFACE, path: `/${key}`, value: REDLETTER_GERMANY[key]},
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
              messageId: 'redletter-germany',
              role: 'ROLE_AGENT',
              parts: messages.map(data => ({data, mediaType: 'application/a2ui+json'})),
            },
          },
          metadata: {a2uiverse: {source: 'holidays', role: 'fragment'}},
        },
      }),
      event({statusUpdate: {taskId, contextId, status: {state: 'TASK_STATE_COMPLETED'}}}),
    ].join('');
    await route.fulfill({status: 200, headers: {'content-type': 'text/event-stream'}, body});
  });
  return {press};
}

test('a country chosen sends the press, and the answer is drawn in place', async ({page}) => {
  const frame = await replay(page);
  const {press} = await answerPress(page);
  const firstRow = await days(frame).first().elementHandle();
  await frame.locator(tag('redletter-select')).locator('select').selectOption('DE');
  const action = await press;
  expect(action['name']).toBe('choose-country');
  expect(action['context']).toEqual({country: 'DE', start: '2027-04-29', end: '2027-05-05'});
  await expect(days(frame)).toHaveCount(1);
  await expect(days(frame).first().locator('.title')).toHaveText('Labour Day');
  await expect(frame.getByText('19 public holidays in 2027')).toBeVisible();
  await expect(frame.getByRole('heading', {name: '29 April to 5 May 2027'})).toBeVisible();
  // Drawn in place: the row element kept is the one first drawn, now Germany's.
  expect(await firstRow!.evaluate(row => row.isConnected)).toBe(true);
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
  await expect(days(frame).first().locator('.title')).toHaveCSS('color', INK.dark);
  await expect(days(frame).first().locator('.mark')).toHaveCSS('color', RED.dark);
  await expect(frame).not.toHaveClass(/(^|\s)dark(\s|$)/);

  await page.emulateMedia({colorScheme: 'light'});
  await expect(days(frame).first().locator('.title')).toHaveCSS('color', INK.light);
  await expect(days(frame).first().locator('.mark')).toHaveCSS('color', RED.light);
  expect(await background()).not.toBe(dark);
});

test('Redletter and Florin on one page are each drawn in their own look', async ({page}) => {
  const frame = await replay(page);
  const florin = page
    .getByTestId('canvas-stage-content')
    .locator(`[data-catalog-build="${buildOf(RATES_CATALOG_ID)}"]`);
  await expect(florin).toHaveCount(1);
  await expect(florin.locator('[data-slot=card-title]')).toHaveText('USD to EUR');
  await expect(florin.locator('[data-slot=card]')).toHaveCSS('padding-top', '16px');
  await expect(days(frame).first().locator('.mark')).toHaveCSS('color', RED.light);
  // Neither reaches into the other: Florin's card class names nothing in Redletter's frame, and
  // Redletter's elements are in no Florin frame.
  await expect(frame.locator('[data-slot=card]')).toHaveCount(0);
  await expect(florin.locator(tag('redletter-item'))).toHaveCount(0);
});

test('the client’s navigation finds a Redletter row by its data path and lands on it', async ({
  page,
}) => {
  const frame = await replay(page, 'redletter-merge');
  const view = page.locator('[data-shell-content][data-surface="shell:synthesis"]');
  const cell = view
    .locator('tbody tr', {hasText: 'Greenery Day'})
    .locator('td:nth-child(2) [role="button"], td:nth-child(2) button')
    .first();
  await cell.click();
  // Focus waits for the scroll to end: the landing is polled for, on the row Greenery Day is.
  const landed = days(frame).nth(2);
  await expect(landed.locator('.title')).toHaveText('Greenery Day');
  await expect.poll(() => landed.evaluate(row => row === document.activeElement)).toBe(true);
  await expect(landed).toHaveAttribute('tabindex', '-1');
});
