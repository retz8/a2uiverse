/**
 * A rule a catalog aims at the document, landed on the build's frame (task-23.8 decision 14): the
 * tag fixture, whose sheet writes its gap on `:root` and a roomier one on `:root.tag-catalog-roomy`,
 * in two builds whose `:root` values differ, each drawn with its own and the real `<html>` holding
 * neither; the state on the root read on the frame or on the real `<html>`; and the GitHub
 * catalog's ProgressBar, whose sheet writes its two variables on `:root` in forced-colours mode.
 */
import {readFileSync} from 'node:fs';
import {test, expect, type Locator, type Page} from '@playwright/test';
import {TAG_BUILDS_FILE, type TagBuilds} from '@a2uiverse/registry-snapshot';

const TAGS = JSON.parse(readFileSync(TAG_BUILDS_FILE, 'utf8')) as TagBuilds;

/** The build's tag: the given tag and the first four bytes of the build's digest in hex. */
const buildTag = (given: string, artifactId: string) =>
  `${given}-${Buffer.from(artifactId.slice('sha256-'.length), 'base64url').subarray(0, 4).toString('hex')}`;

async function replayTags(page: Page): Promise<Locator> {
  await page.goto(`/?beat=tag-builds:${TAGS.first}:${TAGS.second}:${TAGS.twin.build}&instant`);
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  return page.getByTestId('canvas-stage-content');
}

/** The gap the build's container is drawn with. */
const gapOf = (frame: Locator, build: string) =>
  frame.locator(buildTag('tag-stack', build)).evaluate(el => getComputedStyle(el).rowGap);

test('two builds whose `:root` values differ are each drawn with their own, the real `<html>` holding neither', async ({
  page,
}) => {
  const stage = await replayTags(page);
  const first = stage.locator(`[data-catalog-build="${TAGS.first}"]`);
  const second = stage.locator(`[data-catalog-build="${TAGS.second}"]`);
  expect(await gapOf(first, TAGS.first)).toBe('12px');
  expect(await gapOf(second, TAGS.second)).toBe('20px');
  expect(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--tag-catalog-gap'),
    ),
  ).toBe('');
});

test('a rule on state on the root holds when the frame carries the state, and when the real `<html>` does', async ({
  page,
}) => {
  const stage = await replayTags(page);
  const first = stage.locator(`[data-catalog-build="${TAGS.first}"]`);
  const second = stage.locator(`[data-catalog-build="${TAGS.second}"]`);
  // The catalog marks its frame: the state is its frame's alone.
  await first.evaluate(el => el.classList.add('tag-catalog-roomy'));
  expect(await gapOf(first, TAGS.first)).toBe('32px');
  expect(await gapOf(second, TAGS.second)).toBe('20px');
  await first.evaluate(el => el.classList.remove('tag-catalog-roomy'));
  expect(await gapOf(first, TAGS.first)).toBe('12px');
  // State on the real `<html>` reaches every catalog that reads it (SPEC section 16).
  await page.evaluate(() => document.documentElement.classList.add('tag-catalog-roomy'));
  expect(await gapOf(first, TAGS.first)).toBe('32px');
  expect(await gapOf(second, TAGS.second)).toBe('32px');
});

test('the GitHub catalog’s ProgressBar sheet writes its two variables on the frame in forced-colours mode', async ({
  page,
}) => {
  await page.emulateMedia({forcedColors: 'active'});
  await page.goto('/?beat=progress-bar&instant');
  await expect(page.locator('main[data-replay="done"]')).toBeAttached({timeout: 30_000});
  const frame = page.getByTestId('canvas-stage-content').locator('[data-catalog-build]');
  const track = frame.locator('[class*="ProgressBar-ProgressBarContainer"]');
  await expect(track).toHaveCount(1);
  const variables = (el: Element) => {
    const style = getComputedStyle(el);
    return {
      progress: style.getPropertyValue('--progress-bg').trim(),
      track: style.getPropertyValue('--progressBar-track-bgColor').trim(),
    };
  };
  expect(await frame.evaluate(variables)).toEqual({progress: 'LinkText', track: 'CanvasText'});
  // The bar reads the first from the frame. Primer's theme element, the catalog's Provider inside
  // the frame, writes the track's colour itself, as it outranks `:root` on Primer's own pages.
  expect((await track.evaluate(variables)).progress).toBe('LinkText');
});
