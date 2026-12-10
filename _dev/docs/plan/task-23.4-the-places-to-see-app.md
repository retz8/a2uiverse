# 23.4 — The places to see app: plan

The plan for the [23.4 task spec](../spec/task-23.4-the-places-to-see-app.md). Gazetteer's code lands on `main` of `a2uiverse-apps`; the launcher's row, the registry snapshot's pin, the beats, the browser tests and the documents land on `main` here.

## Found before the steps

Read on 2026-12-10 from English Wikipedia's Action API, each request carrying Gazetteer's `User-Agent`.

1. A title resolves with `redirects`: "Lisboa" answers as "Lisbon". The page answers its coordinates, its one-line description and, for a disambiguation page, `pageprops.disambiguation`: "Nara" and "Springfield" both are one.
2. A search of category titles, `intitle:"Tourist attractions in"` and the city's name in namespace 14, answers "Tourist attractions in Kyoto" before "Tourist attractions in Kyoto Prefecture", "Tourist attractions in Nara Prefecture" before "Tourist attractions in Nara (city)" for "Nara, Nara", and "Tourist attractions in Jeju Province" alone for Jeju.
3. The places search as a generator answers each page's `index`, its place in the search's order, beside its title, its description, its page's address (`inprop=url`) and its free photo (`pilicense=free`) at the width asked: `pithumbsize=250` answers a thumbnail 250 px wide on `thumb.wikimedia.org`. Kyoto's first eight hold Kyoto University, Doshisha University and Ritsumeikan University beside five sights. The continuation is `continue.gsroffset`.
4. The places search can answer `cirrussearch-too-busy-error`, "Search is currently too busy. Please try again later.", and answered the same request five seconds later.
5. `prop=imageinfo` on `File:` titles through English Wikipedia answers a Commons file's `extmetadata`, `Artist` as HTML, `LicenseShortName` and `LicenseUrl`, and its `descriptionurl` on Commons. Some files carry no `Artist`: `Yasaka_jinja.jpg` and `NinomaruPalace.jpg`.
6. `@a2ui/web_core` 0.17.0's data model writes `/places/8` on an array of eight as its ninth entry, so an answer can add rows one path each.

## The open items

1. **The components' properties.** `Stack`: `children`, `direction` (`vertical`, `horizontal`), `align` (`start`, `center`, `end`), `gap` (`small`, `medium`, `large`). `List`: `children`, a hairline between its rows. `Text`: `text`, `variant` (`heading`, `body`, `quiet`), a heading in the serif. `Image`: `url`, `description`, a square 4.5 rem wide. `Link`: `text`, `url`, `variant` (`name`, `quiet`), a name in the serif, opening `http` and `https` addresses alone in a new tab. `Button`: `label`, `action`. A `Text`, `Link` or `Button` whose words are empty, and an `Image` whose `url` is empty, draws nothing.
2. **The words.** The credit: "Photo: <author>, <licence>", and "Photo on Wikimedia Commons, <licence>" for a file whose author Commons does not give, the author's HTML read as text. The line under the list: "Text from Wikipedia, under CC BY-SA 4.0", linked to the licence, `https://creativecommons.org/licenses/by-sa/4.0/`. The answers in words, each with no surface: a name Wikipedia holds as several places, "Wikipedia has several places called <name>. Which one do you mean?"; a question naming no city, "Which city would you like places to see in?"; a name Wikipedia has no page for, "Gazetteer couldn't find <name> on Wikipedia."; a city with no tourist-attractions category found, "Wikipedia doesn't list places to see in <title>."; Wikipedia refusing or not reached, "Wikipedia couldn't be reached. Please try again in a moment."
3. **The category.** The search of category titles for the city's title, its part after a comma or inside parentheses left out, answers several; the first of these is taken: "Tourist attractions in <title>", then "Tourist attractions in <name> (city)", then the first answered whose title holds the name's first word.
4. **The photo's width** is 250 px.
5. **The canned screen** is the beat `gazetteer`: Kyoto's first eight places as the agent's `deterministic` mode paints them, beside Redletter's Japan over Golden Week and Florin's converter, three catalogs of custom elements on one canvas. "More places" is answered in the test with the agent's own answer for Kyoto's next eight, recorded into the beat file. The navigation test is a browser test over `gazetteer-merge`, a merged view whose cell refs a Gazetteer place by its name, over the same screen.
6. **The Python functions.** `app/wikipedia.py` holds `Live` and `Snapshot`, each with `city(name)` and `places(category, latitude, longitude, offset)`. The tools of the two model modes are `find_city(name)`, answering the city's title, description, page, coordinates and category, or that it is ambiguous, not found or has no category, and `places_to_see(category, latitude, longitude, offset)`, answering eight places and the offset of the next eight, or none.

## Choices the spec leaves to the code

1. The data model, written one path at a time, `/city`, `/search`, `/places` and `/more` each in an `updateDataModel` of its own: `/city`, `{title, description}`; `/search`, `{category, latitude, longitude, next}`, `next` the offset of the next places or `-1`; `/places`, the rows, each `{name, description, page, photo, credit, source}`, `photo`, `credit` and `source` empty for a place with no free photo; `/more`, "More places", or empty when no more places follow.
2. A place's photo has an empty description: its name beside it says what it shows, as [W3C's images tutorial](https://www.w3.org/WAI/tutorials/images/decorative/) has an image whose information adjacent text already gives, and the name is the one component of the row bound to the place's name, where navigation lands.
3. The press is `more-places`, its context `{category, latitude, longitude, offset}`, each bound by path. Its answer is `updateDataModel` alone: each new place at `/places/<n>`, then `/search/next` and `/more`.
4. The look: the serif `ui-serif, Georgia, serif`, the default `system-ui, sans-serif`, ink, quiet ink and the hairline as `light-dark()` pairs in each element's own `:host` under `color-scheme: light dark`.
5. The glue module `src/glue.ts` exports `useNode`, which feeds a node's props into a Vue `shallowRef` through web_core's `effect` and `getValue`, ending the effect when the node changes or the component unmounts, and `useChildElements`, which makes a container's children's elements by their entries' tags into the host's light DOM after it is mounted, reconciles them in place, and takes them away when it unmounts; the prop helpers are Redletter's.

## Steps

Each step's checks pass before the next.

1. **The scaffold**: `create-a2ui-agent places --id places --display-name Gazetteer --catalog custom --ecosystem --port 11009`, the agent kept and moved to the path form, the React catalog deleted, `places-catalog` made with `npm create vue@latest` with TypeScript and Vitest.
2. **The agent**: the card, Wikipedia and the snapshot with its script, the surfaces, `deterministic`'s answers, the tools, the prompt prose, the knowledge and the examples; its tests.
3. **The catalog**: the six components, the glue, the catalog and its schema, the Vite library build, its tests in Vitest on jsdom; the lint block and the formatter; `stellify check` and `stellify pack`.
4. **The platform**: the roster's row, the snapshot's pin, the beats and the browser tests.
5. **The first live runs**, through the tunnel.
6. **The documents** of decision 21.
