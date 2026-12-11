# 23.7 — Acceptance

Sub-task 23.7 of [Phase 23](phase-23-universal-catalogs.md) in [`_dev/TODO.md`](../../TODO.md), the phase's last. It proves the phase under decision 16 of the phase spec (what proves the phase), settles its open item 11 (the words of the travel question), and writes the documents of its decision 17 (the documents the phase changes) that no earlier sub-task wrote.

The upstream check (phase decision 15) read `upstream/main` at `0cad6bca0` of 2026-12-10 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/markdown-it` at 0.2.5, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.9.0, `a2ui-agent-sdk` at 0.14.0, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.1 on PyPI, each the version both repos pin, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. The five commits since the last check, at `fa3cc5efa`, touch none of the sources of those packages.

These words are used throughout.

1. Florin is the exchange rates app, in `rates/` of `a2uiverse-apps`, its catalog in Angular on Spartan UI ([its spec](task-23.2-the-exchange-rates-app.md)). Redletter is the public holidays app, in `holidays/`, its catalog in Svelte ([its spec](task-23.3-the-public-holidays-app.md)). Gazetteer is the places to see app, in `places/`, its catalog in Vue ([its spec](task-23.4-the-places-to-see-app.md)). The three new apps are these three.
2. Weathervane is the weather agent over Open-Meteo and Shelfmark the book finder over Open Library, the two long-tail agents of Phase 22. The six apps are the three new apps, Weathervane, Shelfmark and Google Calendar.
3. Stellify is the platform's pack and publish tool. The launcher is the set of scripts in `scripts/` of `a2uiverse` that starts the apps ([its README](../../../scripts/README.md)).
4. The sitting is the one live run in the browser through the tunnel ([tunnel environment](../tunnel-environment.md)) that decision 16 of the phase spec asks for. The trip is the city and the days the travel question names.
5. The offer is what the shell draws in a slot for a capability the Planner wants and no installed app serves: each app the Planner chose from the Store, with Install (section 8 of [`SPEC.md`](../../../SPEC.md)).
6. A press is the A2UI `action` message a client sends when the person presses something inside a fragment.
7. The Router is the orchestrator's step that ranks the installed apps against a question and shows the Planner the first of them. The Synthesizer is the model call that writes the merged view.
8. The test account is the dedicated test Google account whose primary calendar is the demo calendar. The seed is the script of `calendar/agent/` in `a2uiverse-apps` that wipes that calendar and fills it again.
9. The notes file is [`_dev/docs/phase-23-universal-catalogs-notes.md`](../phase-23-universal-catalogs-notes.md). The findings files are [`_dev/a2ui-findings.md`](../../a2ui-findings.md) and [`_dev/a2a-findings.md`](../../a2a-findings.md).

Read on 2026-12-11, the facts these decisions rest on.

1. No new app has been left uninstalled, offered in a slot, installed from an offer, or had its preview drawn in the Store. The three have not stood on one canvas, and none has stood beside Weathervane, Shelfmark or Google Calendar. The merged views over them are the hand-built `redletter-merge` and `gazetteer-merge` beats of the client, each over one source. Stellify's preview has not run on any of the three: the marketplace took each one's preview itself at publish.
2. Weathervane holds seven days from the day it is asked, and shows no past weather.
3. Nager.Date, read on this day, has South Africa's next public holidays on 16 December (Day of Reconciliation), 25 and 26 December 2026 and 1 January 2027, and South Korea's on 25 December 2026 (Christmas Day) and 1 January 2027.
4. Redletter writes a day as a bare date, `2027-04-29`. Google Calendar writes a date with a clock, `2026-09-19T11:00:00Z`. Weathervane's model writes a day in words, "Saturday 5 December", with no year. The shell reads a value as a time only when it has a four-digit year and a clock ([`docs/design/synthesis.md`](../../../docs/design/synthesis.md)). No merged view across these three has run, live or in a test.
5. The Router keeps the first five apps it ranks, a limit an environment variable of the orchestrator sets, and ranks the platform's own card beside the installed apps' ([`docs/design/orchestrator.md`](../../../docs/design/orchestrator.md)). The most apps one question has been spread over in any acceptance record is four.
6. The launcher's `default` tier holds Google Calendar on port 11003, its `long-tail` tier Weathervane on 13001 and Shelfmark on 13002, and its `travel` tier Florin on 11007, Redletter on 11008 and Gazetteer on 11009. It joins tiers, narrows them to named apps, publishes each app through Stellify under one flag, leaves named apps uninstalled under another, and keeps each agent's sign-in store in a folder it is given. It previews only an app whose card asks sign-in. The six apps have not been started in one launch.
7. The seed dates its events from the day it runs, at one day before, on the day, and one, two and four days after, in the calendar's own time zone, America/Detroit. It needs the test account's Google token to carry access to add events, which Google Calendar takes through Allow on an event added from the canvas (decision 4 of the [18.4 spec](task-18.4-dry-run.md), as amended). The sign-in store in the apps checkout is of 2026-11-29, and Google ends each sign-in after 7 days (section 16 of `SPEC.md`).
8. Decision 13 of the [21.21 spec](task-21.21-integration-and-acceptance.md) (who does what) has the owner make "every sign-in to a real vendor (Google, GitHub, Linear, CircleCI)" and press "any consent card that names a new permission", and has Claude stop "at such a card and at a vendor's sign-in window", typing and reading "no credential of a real vendor".
9. Florin's agent answers a currency chosen and a swap, and an amount typed recomputes on the page with no request. Redletter's agent answers a country chosen, and a year's list opens on the page with no request. Gazetteer's agent answers "More places". In Redletter's first live runs its select was driven by a scripted event, the screenshot tool not driving a native select's list.
10. The Planner's default model is `claude-sonnet-5-5` and the Synthesizer's `gemini-3.8-flash`. The agent kit's default is `gemini-3.8-flash`, which Gazetteer and Google Calendar run on. Florin's and Redletter's first live runs were on `claude-haiku-5-5`, thinking off, named in each agent's local `.env`, which is not tracked. Weathervane and Shelfmark each default to `claude-sonnet-5-5`.
11. In the first live runs Gazetteer's first answer to a question failed at 44.2 s and its second painted, and Redletter's first attempt at one answer broke its JSON and the kit's retry passed.
12. `pnpm verify` in `a2uiverse-apps` covers each new catalog's build, typecheck, tests and Stellify's check, with lint and formatting at the root. The client's browser suite and its live suite are not part of `pnpm verify` ([the client's README](../../../apps/client/README.md)). The browser suite holds the tests item 2 of phase decision 16 names: a catalog of custom elements drawn and two builds on one page in `e2e/tag-builds.spec.ts`, and navigation into a nested open shadow root in `e2e/shadow-navigation.spec.ts`. Its last recorded count is 182, of 2026-12-08, before sub-tasks 23.8, 23.3, 23.5 and 23.4 ended. The live suite last ran 7 of 7 on 2026-12-02, before the phase changed the client's catalog loader and its navigation. Weathervane's tests, formatting check and lint run under no command of either repo, and its pins moved twice in the phase.
13. Findings 56, 57 and 58 of `_dev/a2ui-findings.md` are the finding candidates the earlier sub-task specs named, and the phase's one platform finding became sub-task 23.8. Three facts about `@a2ui/web_core` 0.17.0 in the notes file, items 10 to 12 of what building Florin took, are in no findings file and are dropped nowhere: a catalog function's arguments are checked against its schema before they are resolved; `BASIC_FUNCTIONS` holds `@index`, which a catalog document does not declare; `formatDate` reads `EEE` by writing the short weekday three times.
14. Section 9.2 of `SPEC.md` names "the eight app catalogs" by path, without the three new ones, and its section 15 was not changed in the phase. [`docs/design/app-install.md`](../../../docs/design/app-install.md) says "seven" of the catalog packages in three places, its table of apps has no row for Shelfmark, Florin, Redletter or Gazetteer, and its account of the launcher's tiers is from before the `travel` tier. [`docs/design/client.md`](../../../docs/design/client.md) and the platform's [`README.md`](../../../README.md) each say "seven catalog packages"; the registry snapshot holds ten. The opening sentence of the root README of `a2uiverse-apps` names no travel app. [Stellify's README](../../../packages/stellify/README.md) links upstream's guide at `f30d0c1bf` and names `GenericBinder` and `ComponentContext`, where the three new catalogs bind from `node`, and says nothing of a rule aimed at the document or of a catalog marking its frame.
15. In the first live runs the client's development server drew a blank page through the tunnel and the client was served as a production build on port 5173.

## Scope

1. The gates of both repos, the client's browser suite and its live suite, and Weathervane's own checks.
2. Stellify's preview of each new app, and one launch that publishes the six apps.
3. The sitting: Google Calendar signed in and seeded on a first canvas; the travel question on a second, answered by the six apps, Redletter offered, seen in the Store and installed in its slot; the merged view over the days and the press from it into Redletter's fragment; a press inside each new fragment.
4. The findings of the phase, each accounted for.
5. The documents of decision 15.
6. Out: any app beyond the six; a sign-in card on the travel canvas; a change to any agent for the merged view; a recording or a sitting log; reporting a finding upstream.

## Locked decisions

### 1. The city and the days follow a rule, filled in on the sitting's day

The trip's days lie inside Weathervane's seven days and hold one public holiday of the city's country. The city and the days are filled in on the sitting's day from this table.

| The sitting is held     | The trip                                         |
| ----------------------- | ------------------------------------------------ |
| up to 14 December 2026  | Cape Town, 14 to 17 December 2026                |
| 19 to 23 December 2026  | Seoul, 23 to 26 December 2026                    |
| 26 to 30 December 2026  | Seoul, 30 December 2026 to 2 January 2027        |

### 2. One launch, only the six apps

One launch starts the six apps and no other, and publishes all six. Florin, Gazetteer, Weathervane, Shelfmark and Google Calendar are installed, and Redletter is left uninstalled, in the Store for a slot to offer. The kit agents run in `live`.

### 3. The Router's five places stay on their default

The Router's limit stays at five. If the orchestrator's journal shows an app of the travel question left off the Router's list, the sitting goes on with the limit at six, and the finding is a Backlog line of `_dev/TODO.md` with what the journal showed.

### 4. The travel question

The sitting asks, in these words, the trip filled in under decision 1:

> I'm in {city} from {first day} to {last day}. Day by day, what's the weather, what's on my calendar, and is anything closed for a public holiday? Also, what should I see there, what are 500 US dollars worth there, and is there a good book about {city}?

It names no app.

### 5. Google Calendar is signed in and seeded on a first canvas

In the sitting's own launch, a first canvas asks Google Calendar: "Add 'Pack for the trip' to my calendar tomorrow at 10:00." The owner signs in there with the test account and presses Allow. The seed then runs from the scratch sign-in store, and the travel question is asked on a new canvas, where Google Calendar answers with no sign-in asked.

After the seed, the list of events it printed is read. At least one event falls inside the trip's days as the owner's clock reads them. If none does, it comes back to the owner before the travel question.

### 6. The order of acts on the travel canvas

1. The travel question is asked. Five slots fill, Redletter's offer stands in the sixth, and the first merged view lands or collapses on its own.
2. Redletter's name in the offer opens the Store on its listing, where its preview is drawn in Redletter's own look. The page is closed with nothing installed.
3. Install is pressed in the slot, and Redletter answers there in place.
4. Redletter joins the merged view, which is judged under decision 7.
5. The holiday's cell is pressed.
6. In Florin an amount is typed, then a currency is chosen through the select, its list drawn inside Florin's frame.
7. In Gazetteer "More places" is pressed.
8. In Redletter another country is chosen in its select, last. The press is made with the keyboard, or by the owner's hand if the browser tool cannot make it, and never by a scripted event. The record says what the merged view did after it.

### 7. What the merged view must hold

The merged view passes when it stands over Redletter's holidays and at least one of Weathervane's days and Google Calendar's events, with the holiday shown in a cell on its day. The press on that cell lands on the holiday's own row inside Redletter's fragment, and not on the fragment's boundary. The record names which of Weathervane and Google Calendar joined, and what the view said of the one that did not.

### 8. Stellify's preview is run by hand, before the first canvas

Once the apps are up, Stellify's preview runs once for each of Florin, Redletter and Gazetteer, on its card with its packed catalog. The launcher packs and publishes all six apps.

### 9. Who does what

Claude runs the launch, the previews, the seed, the gates and the secret sweep, asks both canvases' questions, and makes every press through the tunnel with Claude in Chrome. The owner forwards the ports, makes the Google sign-in and its Allow, and makes the press on Redletter's select if Claude cannot. Each step passes on what the screen and the orchestrator's journal show. Claude stops on a failure, and on a word on screen that reads wrong for a person outside tech, and brings it to the owner.

### 10. A failure, once traced

Each failure is traced to its cause before anything is done about it.

1. A cause in the platform stops the sitting. Its fix is a sub-task of its own, 23.9, under decision 13 of the phase spec (the platform gives way), and lands first.
2. A defect of the app's own is fixed in `a2uiverse-apps`.
3. A cause in a released package is a finding in the findings files, worked around inside the catalog in the smallest way (decision 12 of the phase spec).
4. For a cause outside all three, a model writing one bad paint, a public source not answering, the Planner not offering Redletter on one ask, the slot that failed first takes its own Retry. If that fails too, the question is asked again on a new canvas. A third failure comes back to the owner. A step that passed on the first ask stays passed, Redletter's offer and its install among them. The record names each second try with what the first showed.

### 11. A code change starts the sitting over

After a code change under points 1 to 3 of decision 10, the sitting runs again from the top: a fresh launch on fresh scratch state, the trip read again from decision 1's table, the owner's Google sign-in made again, and both canvases. The sitting that passes is one launch with no code change inside it.

### 12. Scratch state, swept and deleted

The orchestrator's state, the marketplace's state, the dev publisher file and the agents' sign-in stores sit in a scratch folder outside both checkouts. The main checkout's own dev state is read before and after and is unchanged. After the sitting passes, the secret sweep runs over the scratch state and the launch's captured output, and the scratch folder is deleted.

### 13. Each part runs on the model it last ran live on

The Planner runs on `claude-sonnet-5-5` and the Synthesizer on `gemini-3.8-flash`. Florin and Redletter run on `claude-haiku-5-5` through their local setting. Gazetteer and Google Calendar run on `gemini-3.8-flash`, and Weathervane and Shelfmark each on `claude-sonnet-5-5`. The record names every model, and says that Florin's and Redletter's is a local setting and not the kit's default.

### 14. The gates run uncached at the final commits

After the sitting and after every fix has landed, each of these runs once: `pnpm verify` uncached in both repos, the client's browser suite, the client's live suite, and Weathervane's tests, its formatting check and its lint by hand in its folder. The record gives each count.

### 15. The documents

1. `SPEC.md`, section 9.2: the sentence on a first-party catalog's id says eleven app catalogs, with `rates/rates-catalog`, `holidays/holidays-catalog` and `places/places-catalog` among their paths.
2. `SPEC.md`, section 15: one row. Reused: "Upstream's universal contract, a custom element used as a component". New: "Catalogs of custom elements in Angular on Spartan UI, Svelte and Vue · a tag named for each build".
3. `docs/design/app-install.md`: the count of catalog packages in its three places, a row for each of Shelfmark, Florin, Redletter and Gazetteer in its table of apps, and the launcher's tiers as they are.
4. `docs/design/client.md` and the platform's `README.md`: the count of catalog packages.
5. The root README of `a2uiverse-apps`: its opening sentence names the travel apps.
6. Stellify's README: upstream's guide as the three new catalogs follow it, binding from `node`; a rule aimed at the document landing on the frame; a catalog marking its own frame.
7. The notes file: a section for the acceptance.
8. The phase spec: its open item 11 marked settled by this spec.
9. The findings files, under decision 16.
10. `_dev/TODO.md`: its own line, and the Backlog line of decision 3 if the sitting meets that limit.

A sentence the sitting itself makes false is added to this list when it is found.

### 16. Every finding candidate is accounted for

Each of the three facts about `@a2ui/web_core` 0.17.0 that the notes file holds and no findings file does is reproduced against that release, read against upstream's documentation at the pinned commit `09ef3e628`, and checked against the findings already recorded. It is then a finding in `_dev/a2ui-findings.md`, or dropped with its reason in the message of this sub-task's done commit. What the sitting finds is recorded the same way. Nothing is reported upstream in this sub-task.

### 17. The record is the done-notes and the notes file

The sitting is recorded in the message of this sub-task's done commit and in the notes file's section for the acceptance. No sitting log is written and no recording is made.

### 18. The ports, the client's build, and light or dark

The owner forwards three ports and sets them Public: the client's 5173, the orchestrator's 10001 and Google Calendar's sign-in port 11003. The client is served as a production build. The sitting runs in whichever of light and dark the browser at the unit is set to, and the record says which.

## Invariants

1. Every run of the sitting is live (phase invariant 5).
2. No agent is changed for the merged view (phase invariant 3), and no catalog is changed to suit the platform (decision 13 of the phase spec).
3. The main checkout's own dev state reads after this sub-task as it did before it.
4. Claude types and reads no credential of a real vendor.
