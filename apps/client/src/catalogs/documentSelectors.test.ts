/**
 * A document selector read as the build's frame (task-23.8 decisions 1 to 5), a case for each form
 * the survey read, each rule quoted from its library's published stylesheet or source.
 */
import {describe, expect, it} from 'vitest';
import {readDocumentAsFrame, readSelector} from './documentSelectors';

const ROOT = '[data-catalog-build="sha256-abc"]';
const read = (rule: string) => readDocumentAsFrame(rule, ROOT);

describe('variables at a document selector inside a block', () => {
  it('reads `:root` inside `@layer` as the frame, `:host` left as written (Tailwind 4, in Florin’s packed sheet)', () => {
    expect(read('@layer theme{:root,:host{--spacing: .25rem;--text-sm: .875rem}}')).toBe(
      '@layer theme{:where(:scope):is(:root, *),:host{--spacing: .25rem;--text-sm: .875rem}}',
    );
  });

  it('reads `:root` inside `@supports` inside `@layer` (Tailwind 4, in Florin’s packed sheet)', () => {
    expect(
      read(
        '@layer properties{@supports ((-webkit-hyphens: none) and (not (margin-trim: block))){:root,:host{--shimmer-angle: 20deg}*,:before,:after,::backdrop{--tw-rotate-x: initial}}}',
      ),
    ).toBe(
      '@layer properties{@supports ((-webkit-hyphens: none) and (not (margin-trim: block))){:where(:scope):is(:root, *),:host{--shimmer-angle: 20deg}*,:before,:after,::backdrop{--tw-rotate-x: initial}}}',
    );
  });

  it('reads `:root` inside `@media` inside `@supports` (Radix Themes 3.3.0)', () => {
    expect(
      read(
        '@supports (color: color(display-p3 1 1 1)) {\n  @media (color-gamut: p3) {\n    :root, .light, .light-theme {\n      --gray-1: color(display-p3 0.988 0.988 0.988);\n    }\n  }\n}',
      ),
    ).toBe(
      '@supports (color: color(display-p3 1 1 1)) {\n  @media (color-gamut: p3) {\n    :where(:scope):is(:root, *), .light, .light-theme {\n      --gray-1: color(display-p3 0.988 0.988 0.988);\n    }\n  }\n}',
    );
  });

  it('reads `:root` inside `@media` (Bootstrap 5.3.9)', () => {
    expect(
      read(
        '@media (prefers-reduced-motion: no-preference) {\n  :root {\n    scroll-behavior: smooth;\n  }\n}',
      ),
    ).toBe(
      '@media (prefers-reduced-motion: no-preference) {\n  :where(:scope):is(:root, *) {\n    scroll-behavior: smooth;\n  }\n}',
    );
  });
});

describe('a document selector at the top level', () => {
  it('reads a top-level `:root` (Spartan UI’s theme, in Florin’s packed sheet)', () => {
    expect(read(':root{color-scheme:light;--radius: .625rem}')).toBe(
      ':where(:scope):is(:root, *){color-scheme:light;--radius: .625rem}',
    );
  });

  it('reads a top-level `html` (Angular Material 22.3.2’s prebuilt theme)', () => {
    expect(read('html {\n  --mat-sys-background: #faf9fd;\n}')).toBe(
      ':where(:scope):is(html, *) {\n  --mat-sys-background: #faf9fd;\n}',
    );
  });

  it('reads text defaults on `html` and on `body` (Bootstrap 5.3.9)', () => {
    expect(read('body {\n  margin: 0;\n  font-family: var(--bs-body-font-family);\n}')).toBe(
      ':where(:scope):is(body, *) {\n  margin: 0;\n  font-family: var(--bs-body-font-family);\n}',
    );
    expect(read('html,\nbody {\n  width: 100%;\n  height: 100%;\n}')).toBe(
      ':where(:scope):is(html, *),\n:where(:scope):is(body, *) {\n  width: 100%;\n  height: 100%;\n}',
    );
  });
});

describe('state on the root (decision 5)', () => {
  it('reads state asked of `:root` on the frame or on the real `<html>` (Mantine 9.9.0)', () => {
    expect(
      read(
        ":root[data-mantine-color-scheme='dark'],\n:host([data-mantine-color-scheme='dark']) {\n  --mantine-color-scheme: dark;\n}",
      ),
    ).toBe(
      ":where(:scope:is([data-mantine-color-scheme='dark'], :root[data-mantine-color-scheme='dark'] *)):is(:root[data-mantine-color-scheme='dark'], *),\n:host([data-mantine-color-scheme='dark']) {\n  --mantine-color-scheme: dark;\n}",
    );
  });

  it('reads state asked of `body` on the frame or on the real `<body>` (Radix’s dialog, through react-remove-scroll-bar 2.3.8)', () => {
    expect(read('body[data-scroll-locked] {\n  --removed-body-scroll-bar-size: 15px;\n}')).toBe(
      ':where(:scope:is([data-scroll-locked], body[data-scroll-locked] *)):is(body[data-scroll-locked], *) {\n  --removed-body-scroll-bar-size: 15px;\n}',
    );
  });

  it('reads a class on `:root` (Spartan UI’s dark theme, in Florin’s packed sheet)', () => {
    expect(read(':root.dark{color-scheme:dark}')).toBe(
      ':where(:scope:is(.dark, :root.dark *)):is(:root.dark, *){color-scheme:dark}',
    );
  });
});

describe('a document selector as an ancestor', () => {
  it('reads `html` before an attribute (Ant Design 5.29.3)', () => {
    expect(
      read("button,\nhtml [type='button'],\n[type='reset'] {\n  -webkit-appearance: button;\n}"),
    ).toBe(
      "button,\n:where(:scope):is(html, *) [type='button'],\n[type='reset'] {\n  -webkit-appearance: button;\n}",
    );
  });

  it('reads `:root` before a class (Carbon’s styles 1.121.0)', () => {
    expect(
      read(
        ':root .cds--user-avatar--order-1-cyan,\n.cds--g10 .cds--user-avatar--order-1-cyan {\n  background-color: #0072c3;\n}',
      ),
    ).toBe(
      ':where(:scope):is(:root, *) .cds--user-avatar--order-1-cyan,\n.cds--g10 .cds--user-avatar--order-1-cyan {\n  background-color: #0072c3;\n}',
    );
  });

  it('reads `:root &` in a nested rule (Chakra UI 3.38.0’s light condition)', () => {
    expect(read('.chakra-button { :root &, .light & { color: black; } }')).toBe(
      '.chakra-button { :where(:scope):is(:root, *) &, .light & { color: black; } }',
    );
  });
});

describe('document selectors that follow one another (decision 3)', () => {
  it('reads `html body` as one frame (Ant Design 5.29.3’s scroll locker)', () => {
    expect(read('\nhtml body {\n  overflow-y: hidden;\n  width: calc(100% - 15px);\n}')).toBe(
      '\n:where(:scope):is(html body, *) {\n  overflow-y: hidden;\n  width: calc(100% - 15px);\n}',
    );
  });

  it('reads `html.a body.b` as the frame carrying both, its pseudo-element kept after it', () => {
    expect(read('html.a > body.b .x::after { content: ""; }')).toBe(
      ':where(:scope:is(.a, :root.a *):is(.b, body.b *)):is(html.a > body.b, *) .x::after { content: ""; }',
    );
  });
});

describe('a document selector inside a selector’s argument', () => {
  it('reads `:root` inside `:where()` (Chakra UI 3.38.0’s variables root)', () => {
    expect(read(':where(:root, :host) { --chakra-colors-bg: white; }')).toBe(
      ':where(:where(:scope):is(:root, *), :host) { --chakra-colors-bg: white; }',
    );
  });

  it('reads `:root` with `:has()` (Radix Themes 3.3.0)', () => {
    const state =
      ":where(:has(.radix-themes[data-is-root-theme='true']:where(.dark, .dark-theme)))";
    expect(
      read(`.radix-themes:where(.dark, .dark-theme),\n  :root${state} {\n  color-scheme: dark;\n}`),
    ).toBe(
      `.radix-themes:where(.dark, .dark-theme),\n  :where(:scope:is(${state}, :root${state} *)):is(:root${state}, *) {\n  color-scheme: dark;\n}`,
    );
  });

  it('reads `:root` inside `:not()` and `:is()`', () => {
    expect(readSelector('.a:not(:root) .b', ':scope')).toBe(
      '.a:not(:where(:scope):is(:root, *)) .b',
    );
    expect(readSelector('.a:is(html *)', ':scope')).toBe('.a:is(:where(:scope):is(html, *) *)');
  });
});

describe('what the reading leaves as written', () => {
  it('returns a rule with no document selector as it went in', () => {
    for (const rule of [
      '.x:is(.dark *) { color: red; }',
      '.html, #body, tbody, [data-html], .card-body, .dark\\:bg-body:hover { color: red; }',
      '@media (min-width: 40rem) { .a > .b + .c ~ .d { color: red; } }',
      "[data-x=':root html'] { color: red; }",
    ]) {
      expect(read(rule)).toBe(rule);
    }
  });

  it('leaves what is not a selector alone: keyframes, a custom property’s braces, a string', () => {
    expect(read('@keyframes body { from { opacity: 0; } }')).toBe(
      '@keyframes body { from { opacity: 0; } }',
    );
    expect(read('.a { --x: { html: 1 }; content: "html {"; }')).toBe(
      '.a { --x: { html: 1 }; content: "html {"; }',
    );
  });

  it('keeps `:host` as written', () => {
    expect(read(':host { display: block; }')).toBe(':host { display: block; }');
  });
});

describe('inside a vendor’s own `@scope`', () => {
  it('stands for the frame by its own selector, where `:scope` is the vendor’s root', () => {
    expect(read('@scope (.card) { :root.dark & { color: white; } }')).toBe(
      `@scope (.card) { :where(${ROOT}:is(.dark, :root.dark *)):is(:root.dark, *) & { color: white; } }`,
    );
  });

  it('reads the scope’s own root and limit as the loader’s frame', () => {
    expect(read('@scope (:root.dark .card) to (.slot) { .title { color: white; } }')).toBe(
      '@scope (:where(:scope:is(.dark, :root.dark *)):is(:root.dark, *) .card) to (.slot) { .title { color: white; } }',
    );
  });
});
