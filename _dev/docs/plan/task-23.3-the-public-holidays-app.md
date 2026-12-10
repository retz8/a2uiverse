# 23.3 — The public holidays app: plan

The plan for the [23.3 task spec](../spec/task-23.3-the-public-holidays-app.md). Redletter's code lands on `main` of `a2uiverse-apps`; the launcher's row, the registry snapshot's pin, the beat, the browser tests and the documents land on `main` here.

## Found before the steps

Read on 2026-12-10.

1. Nager.Date's v4 answers a country it lists with no holidays for, such as Thailand, with HTTP 204 and no body; a year it does not answer with 400 and `"The specified year '2032' is not supported."`; an unknown code with 404 and `"Unknown country code"`. `Countries/Available` lists 204 countries, each `{countryCode, name}`. `Holidays/JP/Next` on 2026-12-10 starts at 2027-01-01.
2. `a2ui-agent-sdk` 0.14.0 adds one line to the prompt it writes, that a component id is an identifier of letters, digits and underscores. Each kit agent's golden prompt skeleton carries it; nothing else in the eight agents, the kit or Weathervane changed under the two releases.
3. A press from a fragment is sent by the canvas's own sender, never the replay's: in the replay suite a test that makes one answers the orchestrator's card and its stream itself.

## The open items

1. **The components' properties.** `Stack`: `children`, `direction` (`vertical`, `horizontal`), `align` (`start`, `center`, `end`, `baseline`). `List`: `children`. `Disclosure`: `summary`, `children`. `Text`: `text`, `variant` (`heading`, `body`, `quiet`). `Select`: `label`, `value`, `options`, `action`. `Item`: `mark`, `title`, `note`. A `Text` whose text is empty draws nothing.
2. **The words.** A period with no holiday: "No public holidays in these days. The next is <name>, on <weekday> <day> <month> <year>." A country Nager.Date does not cover, in prose with no surface: "Redletter doesn't have public holidays for <country>." A year Nager.Date does not answer, in prose with no surface: "Redletter doesn't have public holidays for <year>."
3. **`deterministic` opens** on Japan, 29 April to 5 May 2027. The snapshot's holidays are 2027's, and the snapshot stands as of 1 January 2027: a country's next holidays are its next five public holidays from that day.
4. **A period that crosses the turn of a year** takes its rows from both years' lists, and the disclosure counts the year the period starts in. A question naming no days shows the next five public holidays, the heading "Next holidays", and the disclosure counts the year the first of them falls in. A year Nager.Date does not answer is the words of item 2.
5. **The canned beat** is `redletter`: Japan, 29 April to 5 May 2027, as the agent's `deterministic` mode paints it, its data model the snapshot's. The country press is answered in the test from the agent's own answer for Germany over the same days, recorded into the beat file. The navigation test is a browser test over a merged view whose cell refs a Redletter row by its date, over the same beat.

## Choices the spec leaves to the code

1. The data model: `/choice`, the country code the select shows; `/countries`, the select's options, `{value, label}`; `/period`, `{start, end, label}`, `start` and `end` empty for the next holidays; `/days`, the rows, each `{date, name, note}`, the note empty or "In some regions only: <codes>"; `/none`, the line for a period with no holiday, else empty; `/year`, `{year, count, days}`.
2. The press is `choose-country`, its context `{country, start, end}`, each bound by path. Its answer is `updateDataModel` alone on `/choice`, `/days`, `/none` and `/year`.
3. The tools of the two model modes: `list_countries`, `holidays_in_year(country_code, year)` and `next_holidays(country_code)`, each answering as Nager.Date does with the public holidays alone, or with an `error`.
4. The look: `system-ui`, `color-scheme: light dark` on every element, ink, quiet ink, the red accent and the hairline as `light-dark()` pairs in each element's own `:host`.
5. The glue module `src/glue.ts` exports `bindNode`, which feeds a node's props into a Svelte setter through web_core's `effect` and `getValue`, and `ChildElements`, which makes a container's children's elements by their entries' tags into the host's light DOM and reconciles them in place; the prop helpers are Florin's.

## Steps

Each step's checks pass before the next.

1. **The pin move**, in `a2uiverse-apps`: the pins, the lock files, the scaffolder's pin and snapshot, the golden prompts, the READMEs and `CLAUDE.md`; the authority commit in both repos. `pnpm verify` and every agent's tests.
2. **The scaffold**: `create-a2ui-agent holidays --catalog custom --ecosystem`, the agent kept and moved to the path form, the React catalog deleted, `holidays-catalog` made with `npm create vite@latest` on `svelte-ts`.
3. **The agent**: the card, Nager.Date and the snapshot with its script, the surfaces, `deterministic`'s answers, the tools, the prompt prose, the knowledge and the examples; its tests.
4. **The catalog**: the six components, the glue, the catalog and its schema, the Vite library build, its tests in Vitest on jsdom; the lint block and the formatter; `stellify check` and `stellify pack`.
5. **The platform**: the roster's row, the snapshot's pin, the beat and the browser tests.
6. **The first live runs**, through the tunnel.
7. **The documents** of decision 22.
