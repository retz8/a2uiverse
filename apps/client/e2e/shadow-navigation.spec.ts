/**
 * Navigation into shadow roots in a real browser (task-23.5 decision 6): the navigation fixture,
 * whose containers draw their children inside their own shadow roots, under a merged view of the
 * days it lists. A tap on a cell lands on the row it names, inside the list's open shadow root,
 * inside the root's: scrolled into view, the keyboard focus on it, the ring over its box, and
 * nothing sent.
 */
import {readFileSync} from 'node:fs';
import {test, expect} from '@playwright/test';
import {NAV_BUILD_FILE, type NavBuild} from '@a2uiverse/registry-snapshot';

const NAV = JSON.parse(readFileSync(NAV_BUILD_FILE, 'utf8')) as NavBuild;

/** The build's tag for an element the catalog gives `given`: the first four bytes of its digest. */
const tag = (given: string) =>
  `${given}-${Buffer.from(NAV.build.slice('sha256-'.length), 'base64url').subarray(0, 4).toString('hex')}`;

const VIEW = '[data-shell-content][data-surface="shell:synthesis"]';
const RING = '.canvas-landing-ring';

test('a tap on a cell lands on the row it names inside a nested open shadow root', async ({
  page,
}) => {
  await page.goto(`/?beat=shadow-navigation:${NAV.build}&instant`);
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  const frame = page
    .getByTestId('canvas-stage-content')
    .locator(`[data-catalog-build="${NAV.build}"]`);
  // Playwright's CSS reaches through open shadow roots: the rows are the lines inside the list,
  // the panel inside the root; the closed box's line is out of its reach.
  const rows = frame.locator(`${tag('nav-panel')} ${tag('nav-panel')} ${tag('nav-line')}`);
  await expect(rows).toHaveCount(16);
  const name = 'Respect for the Aged Day';
  const row = rows.filter({hasText: name});
  await expect(row).toHaveCount(1);
  // The row stands in the list's shadow root, which stands in the root panel's.
  expect(
    await row.evaluate(element => {
      const list = (element.getRootNode() as ShadowRoot).host;
      return list.getRootNode() instanceof ShadowRoot;
    }),
  ).toBe(true);

  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page
    .locator(`${VIEW} tbody tr`, {hasText: name})
    .locator('td:nth-child(2) [role="button"], td:nth-child(2) button')
    .first()
    .click();

  // Focus waits for the scroll to end; the focused element is read through each shadow root.
  const landedOnRow = () =>
    row.evaluate(element => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active === element;
    });
  await expect.poll(landedOnRow, {timeout: 3000}).toBe(true);
  await expect(row).toHaveAttribute('tabindex', '-1');
  const box = await row.evaluate(element => {
    const {x, y, width, height, top, bottom} = element.getBoundingClientRect();
    return {x, y, width, height, inViewport: top >= 0 && bottom <= window.innerHeight};
  });
  expect(box.inViewport).toBe(true);

  const ring = page.locator(RING);
  await expect(ring).toHaveCount(1);
  const ringBox = await ring.boundingBox();
  expect(Math.abs(ringBox!.x - box.x)).toBeLessThan(2);
  expect(Math.abs(ringBox!.y - box.y)).toBeLessThan(2);
  expect(Math.abs(ringBox!.width - box.width)).toBeLessThan(2);
  expect(Math.abs(ringBox!.height - box.height)).toBeLessThan(2);

  expect(requests).toEqual([]);
});
