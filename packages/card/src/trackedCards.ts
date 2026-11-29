/**
 * The cards this package's tests read (task-20.3 decision 21): the A2A 1.0 fixtures captured
 * here, the platform sdk's card fixtures and the seven Store recordings, each tracked card filed
 * by the A2A version it is written for — one listing `supportedInterfaces` is written for A2A 1.0.
 */
import {readdirSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(here, '..', 'test', 'fixtures');
const SDK_CARDS = join(here, '..', '..', 'sdk', 'js', 'test', 'fixtures', 'cards');
const STORE_RECORDINGS = join(here, '..', '..', '..', 'apps', 'client', 'recordings', 'store');

const json = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const jsonFiles = (dir: string): string[] =>
  readdirSync(dir)
    .filter(name => name.endsWith('.json'))
    .sort();

/** An A2A 1.0 fixture of this package, as served. */
export const fixture = (name: string): unknown => json(join(FIXTURES, name));

/** Every tracked card, as served, by a name saying where it is tracked. */
function trackedCards(): [name: string, card: unknown][] {
  return [
    ...jsonFiles(SDK_CARDS).map((name): [string, unknown] => [
      `the sdk's ${name}`,
      json(join(SDK_CARDS, name)),
    ]),
    ...jsonFiles(STORE_RECORDINGS).map((name): [string, unknown] => [
      `the Store recording ${name}`,
      (json(join(STORE_RECORDINGS, name)) as {entry: {card: unknown}}).entry.card,
    ]),
  ];
}

const writtenFor1_0 = (card: unknown): boolean =>
  Array.isArray((card as {supportedInterfaces?: unknown}).supportedInterfaces);

/** Every tracked card written for A2A 0.3. */
export const trackedLegacyCards = () => trackedCards().filter(([, card]) => !writtenFor1_0(card));

/** Every tracked card written for A2A 1.0. */
export const tracked1_0Cards = () => trackedCards().filter(([, card]) => writtenFor1_0(card));
