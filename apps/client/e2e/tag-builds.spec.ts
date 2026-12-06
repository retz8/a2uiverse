/**
 * The build's tags on the replay suite (task-23.1 decision 12): the tag fixture, a catalog of
 * custom elements of its own packed into the registry snapshot, painted three times on one canvas —
 * its first build, its second with its accent changed, and its twin under a second catalog id that
 * gives the same tags. Each fragment is drawn in its own build, with its bound values and its
 * children, every element under its build's tag, the container styled by its build's stylesheet
 * and the leaf by its own shadow root.
 */
import {readFileSync} from 'node:fs';
import {test, expect, type Locator, type Page} from '@playwright/test';
import {TAG_BUILDS_FILE, type TagBuilds} from '@a2uiverse/registry-snapshot';

const TAGS = JSON.parse(readFileSync(TAG_BUILDS_FILE, 'utf8')) as TagBuilds;

/** The build's tag: the given tag and the first four bytes of the build's digest in hex. */
const buildTag = (given: string, artifactId: string) =>
  `${given}-${Buffer.from(artifactId.slice('sha256-'.length), 'base64url').subarray(0, 4).toString('hex')}`;

/** The fixture's accent in each build: the first's, and the second's. */
const FIRST_ACCENT = 'rgb(31, 122, 77)';
const SECOND_ACCENT = 'rgb(122, 31, 92)';

const FRAGMENTS = [
  {build: TAGS.first, rate: '161.2', accent: FIRST_ACCENT},
  {build: TAGS.second, rate: '161.4', accent: SECOND_ACCENT},
  {build: TAGS.twin.build, rate: '161.6', accent: FIRST_ACCENT},
];

async function replay(page: Page): Promise<Locator> {
  await page.goto(`/?beat=tag-builds:${TAGS.first}:${TAGS.second}:${TAGS.twin.build}&instant`);
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  return page.getByTestId('canvas-stage-content');
}

test('the fixture is drawn with its bound values and its children, under its build’s tags', async ({
  page,
}) => {
  const stage = await replay(page);
  const {build, rate} = FRAGMENTS[0]!;
  const fragment = stage.locator(`[data-catalog-build="${build}"]`);
  const stack = fragment.locator(buildTag('tag-stack', build));
  await expect(stack).toHaveCount(1);
  const stats = stack.locator(buildTag('tag-stat', build));
  await expect(stats).toHaveCount(2);
  await expect(stats.nth(0).locator('.label')).toHaveText('EUR');
  await expect(stats.nth(0).locator('.value')).toHaveText('0.92');
  await expect(stats.nth(1).locator('.label')).toHaveText('JPY');
  await expect(stats.nth(1).locator('.value')).toHaveText(rate);
  // The container takes its build's stylesheet by the class it puts on itself.
  expect(await stack.evaluate(el => getComputedStyle(el).display)).toBe('flex');
  await expect(stage.locator('tag-stack, tag-stat')).toHaveCount(0);
});

test('two builds of it and its twin are each drawn in their own build, under their own tags', async ({
  page,
}) => {
  const stage = await replay(page);
  const tags = new Set<string>();
  for (const {build, rate, accent} of FRAGMENTS) {
    const fragment = stage.locator(`[data-catalog-build="${build}"]`);
    await expect(fragment).toHaveCount(1);
    const stat = fragment.locator(buildTag('tag-stat', build));
    await expect(stat).toHaveCount(2);
    await expect(stat.nth(1).locator('.value')).toHaveText(rate);
    expect(
      await stat
        .nth(1)
        .locator('.value')
        .evaluate(el => getComputedStyle(el).color),
    ).toBe(accent);
    tags.add(buildTag('tag-stat', build));
  }
  expect(tags.size).toBe(3);
});
