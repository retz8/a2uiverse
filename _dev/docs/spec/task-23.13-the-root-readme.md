# Task 23.13 — The root README

Sub-task 23.13 of [`_dev/TODO.md`](../../TODO.md): the root [`README.md`](../../../README.md) of `a2uiverse` is rewritten for where the platform stands after Phase 23, and `_dev/` leaves the repository's tracked tree.

## Scope

- The root README, rewritten: its reader, its identity, its opening, its sections and their order, its diagrams and its pictures.
- Two diagrams and one new still, under `docs/images/`.
- `_dev/` removed from tracking and added to `.gitignore`, with the files the public documents cite moved under `docs/` first and every other link into `_dev/` from a tracked file fixed.

## Locked decisions

### 1. Reader

The README is written for the A2UI community: upstream's maintainers and the people building agents, renderers or catalogs on A2UI.

### 2. Identity

A2UIVerse is a working proof, not a product: real proof of multi-agent coordination on the A2UI protocol and of a store and marketplace ecosystem for the A2UI protocol. The README does not invite the reader to use it as a product.

### 3. Opening

The tagline stays "The application ecosystem for A2UI agents." Under it come the pair of questions (A2UI asks how an agent expresses UI; A2UIVerse asks how the UI and data that many agents express become one application), the sentence that A2UIVerse is to A2UI agents what a browser is to websites, once, and one sentence stating the proof and its three claims, built on A2UI and A2A as released. The inbox GIF opens the page as its first picture. The table mapping the web to A2UIVerse and the line "A2UIVerse = A2UI + Universe" are removed.

### 4. Three claims

The README's spine is three claims: many agents on one screen, a store and a marketplace, and any framework.

### 5. Features grouped under the claims

Each claim is a section that opens with the claim in a sentence, then its features, its pictures and a link to the design record. Every feature of today's "What it does" is kept, the branching trail and back and forward inside each app among them, with their pictures.

- Many agents on one screen: one question answered by several apps at once, each in its slot; the merged view; an app that is slow or fails; every question kept on a trail that branches; back and forward inside each app.
- A store and a marketplace: publish once and install by name; an app offered and installed in the slot that needs it; sign-in drawn only by the shell; an A2UI agent joining unchanged, with upstream's restaurant finder and its recordings.
- Any framework: each app's catalog installed with the app in its own design system; catalogs in React, Angular, Vue and Svelte hosted alike.

### 6. Why universal catalogs

The reason the README gives is that a vendor keeps its own framework and design system, and the host does not need to know which. Upstream's guide to universal components is cited in one supporting sentence.

### 7. What the apps repository proves

`a2uiverse-apps` is presented as the vendor side, independent of the platform: it may not depend on this repository, and an app joins only through its agent card and its packed catalog. Breadth is the evidence, shown as one table of the 13 apps against design system, catalog framework, A2A version and transport, and sign-in. Upstream's restaurant finder, hosted unchanged, is the strongest single case. The agent kit and the scaffolder are left to the apps repository's own README.

### 8. Diagrams

Two diagrams, made with the stack-diagram skill and kept as PNGs under `docs/images/`. They replace the mermaid chart.

- The architecture diagram shows both paths on one picture: the question's path (client, orchestrator, apps, the two models, the marketplace) and how an app arrives (packed and published by Stellify to the marketplace, tried and listed there, installed by the orchestrator by its id). The vendor side sits in its own container outside the platform, with the service logos and upstream's restaurant finder inside it. The framework logos are not on it. If it comes out crowded, it is split into one diagram per path, the second in the store and marketplace section.
- The "any framework" diagram shows the official logos of React, Angular, Vue, Svelte and Lit, each tied to the apps that use it, and one open tile with no logo for any custom element. No framework that has not been run gets a logo.

### 9. Pictures

The inbox GIF is the opening picture. The restaurant finder's recordings serve the store and marketplace claim. A new still of the three travel apps on one canvas serves the third claim, beside the "any framework" diagram, captioned as a hand-built replay.

### 10. What stays out

The findings in upstream A2UI and the pull requests sent upstream, the community proposal, and the aim of being listed among the community projects of the official A2UI documentation are not in the README.

### 11. Page order

1. Opening.
2. Many agents on one screen.
3. A store and a marketplace.
4. Any framework.
5. The apps.
6. Try it, its counts corrected.
7. How it works: the architecture diagram, the five steps of one question, the table of parts, the links to the design records.
8. How fast it answers, folded to its "In short" paragraph and a link, the model table in a collapsed block.
9. Built on, as it is.
10. Where it's headed, Feedback, License.

### 12. Where it's headed

Two bullets: agents on transports other than A2A joining A2UIVerse, and a guide to bringing your own agent.

### 13. License note

The note at the foot of the README names the owners of the framework logos too.

### 14. `_dev/` leaves the tracked tree

`_dev/` is removed from tracking and added to `.gitignore`; its history is kept. Before that, the latency and token measurements and the two sitting logs the README cites move to `docs/runs/`, named for what they record. Every other link into `_dev/` from a tracked file is fixed. `CLAUDE.md` section 3 is reworded where it says `_dev/` is committed on `main`. The nightly routine no longer finding `_dev/` on the remote, and the working copy holding the only copy of `_dev/` from then on, are accepted.

## Open items

- `_dev/` in a private repository of its own, checked out at the same path.
