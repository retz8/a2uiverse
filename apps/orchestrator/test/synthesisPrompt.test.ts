/** The Synthesizer's prompt (task-5.4 decisions 1–4, task-6.3 decision 8): assembly, the worked examples, the turn. */
import {readFileSync} from 'node:fs';
import {refsOf} from '@a2uiverse/sdk';
import {SYNTHESIS_SURFACE_KEEP_SET} from '@a2uiverse/shell-catalog/schema';
import {describe, expect, test} from 'vitest';
import {isDecline} from '../src/synthesizer/document.js';
import {SYNTHESIS_EXAMPLES, TODAY_TIMELINE} from '../src/synthesizer/examples.js';
import {
  buildSynthesisTurn,
  readSynthesizerFiles,
  SYNTHESIS_TAG,
  SYNTHESIZER_ROLE,
  synthesizerSystemPrompt,
} from '../src/synthesizer/prompt.js';

const files = readSynthesizerFiles();

describe('the files read at boot', () => {
  test('the rules doc is synthesis.md, beside the Synthesizer, and names the tag the extractor reads', () => {
    const markdown = readFileSync(
      new URL('../src/synthesizer/synthesis.md', import.meta.url),
      'utf8',
    );
    expect(files.rules).toBe(markdown);
    expect(files.rules).toContain(`<${SYNTHESIS_TAG}>`);
  });

  test('the rules doc teaches the join from the hypothesis, with no domain in it (task-7.6 decisions 3–8)', () => {
    expect(files.rules).toContain('## The join');
    for (const phrase of ['home source', '`match`', '`count`', '`judged`', '/rows/*/']) {
      expect(files.rules, phrase).toContain(phrase);
    }
    expect(files.rules).not.toContain('Say it only when the data says it');
    for (const domain of ['pull request', 'CircleCI', 'Linear', 'camera']) {
      expect(files.rules, domain).not.toContain(domain);
    }
  });

  test('the shell catalog’s guidance carries no domain either: the examples section is where one belongs', () => {
    for (const domain of ['pull request', 'GitHub', 'CircleCI', 'Linear', 'branch', 'camera']) {
      expect(files.guidance, domain).not.toContain(domain);
    }
  });

  test('the catalog is the shell catalog pruned to the synthesis surface’s keep-set', () => {
    expect(Object.keys(files.catalog.components!).sort()).toEqual(
      [...SYNTHESIS_SURFACE_KEEP_SET.components].sort(),
    );
    expect(Object.keys(files.catalog.functions!).sort()).toEqual(
      [...SYNTHESIS_SURFACE_KEEP_SET.functions].sort(),
    );
  });
});

describe('the system prompt', () => {
  const prompt = synthesizerSystemPrompt(files);

  test('is five parts in the kit’s order: role · composition · UI description · schemas · examples', () => {
    const at = (s: string) => {
      const i = prompt.indexOf(s);
      expect(i, s).toBeGreaterThanOrEqual(0);
      return i;
    };
    const order = [
      at(SYNTHESIZER_ROLE),
      at('## Composition:'),
      at('## UI Description:'),
      at('### Catalog Schema:'),
      at('### Output Schema:'),
      at('### Examples:'),
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(prompt.startsWith(SYNTHESIZER_ROLE)).toBe(true);
  });

  test('carries the rules and the guidance verbatim, the pruned catalog, and the output schema', () => {
    expect(prompt).toContain(files.rules.trim());
    expect(prompt).toContain(files.guidance.trim());
    expect(prompt).toContain(JSON.stringify(files.catalog));
    expect(prompt).toContain('"title":"SynthesizeDataModel"');
  });

  test('shows no component or function outside the keep-set', () => {
    const catalog = prompt.slice(
      prompt.indexOf('### Catalog Schema:'),
      prompt.indexOf('### Output Schema:'),
    );
    for (const name of ['Slot', 'Attribution', 'Frame', 'Button', 'TextField']) {
      expect(catalog).not.toContain(`"${name}":{`);
    }
    expect(catalog).not.toContain('"openStore"');
    expect(catalog).toContain('"DerivedValue":{');
  });

  test('renders every example under a BEGIN/END fence with its intent, request, sources and output', () => {
    for (const example of SYNTHESIS_EXAMPLES) {
      expect(prompt).toContain(`---BEGIN ${example.name}---`);
      expect(prompt).toContain(`---END ${example.name}---`);
      expect(prompt).toContain(example.intent);
      expect(prompt).toContain(example.request);
    }
    expect(prompt).toContain('"surface":"gmail:needs-attention"');
  });

  test('examples are overridable, and none renders no section', () => {
    expect(synthesizerSystemPrompt(files, [])).not.toContain('### Examples:');
  });
});

describe('the worked examples', () => {
  test('the camera comparison is not among them: the mock storefronts share one dataset (task-7.6 decision 9)', () => {
    expect(SYNTHESIS_EXAMPLES.map(e => e.name)).toEqual(['today-timeline']);
    expect(synthesizerSystemPrompt(files)).not.toContain('shop-a:list');
  });

  test('the timeline spans three unrelated models, orders the two that share the axis, and groups the one that cannot (task-5.11 decision 5)', () => {
    if (isDecline(TODAY_TIMELINE.output)) throw new Error();
    const {dataModel, sorts} = TODAY_TIMELINE.output;
    expect(new Set(refsOf(dataModel).map(r => r.surface)).size).toBe(3);
    const ordered = refsOf({timeline: dataModel.timeline!});
    const grouped = refsOf({calendar: dataModel.calendar!});
    expect(new Set(ordered.map(r => r.surface))).toEqual(
      new Set(['gmail:needs-attention', 'github:prs-needing-attention']),
    );
    expect(new Set(grouped.map(r => r.surface))).toEqual(
      new Set(['calendar:needs-attention-today']),
    );
    expect(sorts).toHaveLength(1);
    expect(sorts[0]).toMatchObject({path: '/timeline', key: '/when'});
  });

  test('the timeline’s GitHub refs conjoin repository and number: the source paints no single id', () => {
    if (isDecline(TODAY_TIMELINE.output)) throw new Error();
    const github = refsOf(TODAY_TIMELINE.output.dataModel).filter(r =>
      r.surface.startsWith('github:'),
    );
    expect(github.length).toBeGreaterThan(0);
    for (const r of github) expect(r.pointer).toMatch(/^\/prs\[repository="[^"]+",number=\d+\]\//);
  });
});

describe('the turn', () => {
  const base = {
    utterance: 'compare camera prices',
    request: 'compare price per camera; best price first',
    sources: [
      {surface: 'shop-a:list', source: 'shop-a', name: 'Shop A', data: {items: [{id: 'x'}]}},
      {surface: 'shop-b:list', source: 'shop-b', name: 'Shop B', data: {products: []}},
    ],
  };

  test('a fresh call carries the utterance, the request, every source by surface and display name, and the tag', () => {
    const turn = buildSynthesisTurn(base);
    expect(turn).toContain('compare camera prices');
    expect(turn).toContain('compare price per camera; best price first');
    expect(turn).toContain('surface: shop-a:list');
    expect(turn).toContain('Shop B (shop-b)');
    expect(turn).toContain('"id": "x"');
    expect(turn).toContain(`<${SYNTHESIS_TAG}>`);
    expect(turn).not.toContain('previous document');
    expect(turn).not.toContain('What broke');
  });

  test('the columns shown while the view was made follow the request; none, no line (task-7.15)', () => {
    const turn = buildSynthesisTurn({...base, columns: ['Camera', 'Best price', 'Shops']});
    expect(turn).toContain(
      'Request for the merged view:\ncompare price per camera; best price first\n\nColumns shown to the user while the view is made:\nCamera · Best price · Shops',
    );
    expect(buildSynthesisTurn(base)).not.toContain('Columns shown');
  });

  test('marked columns name their source; the sources with no data are named with where they stand (task-8.3 decision 13)', () => {
    const turn = buildSynthesisTurn({
      ...base,
      columns: ['Camera', 'Price at A', 'Price at C'],
      columnSources: [null, 'shop-a', 'shop-c'],
      missing: [
        {source: 'shop-c', name: 'Shop C', state: 'loading'},
        {source: 'shop-d', name: 'Shop D', state: 'failed'},
      ],
    });
    expect(turn).toContain(
      "Columns shown to the user while the view is made, each with the source it belongs to — write them as the Table's columnSources:\n- Camera — no single source\n- Price at A — shop-a\n- Price at C — shop-c",
    );
    expect(turn).toContain(
      'Sources with no data in this view — keep every column marked to one, the empty cell in each of its rows:\n- Shop C (shop-c): has not answered yet\n- Shop D (shop-d): failed',
    );
    expect(buildSynthesisTurn(base)).not.toContain('Sources with no data');
  });

  test('an app installed from the question’s offer is named with the gap it filled; none, no line (task 23.10)', () => {
    const turn = buildSynthesisTurn({
      ...base,
      columns: ['Camera', 'Price at A'],
      columnSources: [null, 'shop-a'],
      installed: [{source: 'shop-b', name: 'Shop B', gap: 'camera shop'}],
    });
    expect(turn).toContain(
      'Apps installed from this question’s offers, which no planned column names — give each a place in the view, a column of its own or its entries as rows, as the request would have asked had it been installed:\n- Shop B (shop-b), installed for "camera shop"',
    );
    expect(buildSynthesisTurn(base)).not.toContain('installed from this question');
  });

  test('a retry carries the errors, one per line, and the failed document to fix', () => {
    const turn = buildSynthesisTurn({
      ...base,
      previous: '{"tree": 1}',
      errors: ['/tree: must be object', '/dataModel: a leaf must be a formula'],
    });
    expect(turn).toContain('- /tree: must be object');
    expect(turn).toContain('- /dataModel: a leaf must be a formula');
    expect(turn).toContain('Your previous document:\n{"tree": 1}');
    expect(turn).toContain('do not start over');
  });

  test('a re-synthesis carries the previous document and the refs that stopped resolving', () => {
    const turn = buildSynthesisTurn({
      ...base,
      previous: {declined: true, reason: 'x'},
      changes: {
        absent: [
          {surface: 'shop-a:list', pointer: '/items[id="gone"]/price'},
          {surface: 'shop-b:list', pointer: '/products[sku="gone"]/price'},
        ],
        appeared: [],
        unheld: [],
        repainted: [],
      },
    });
    expect(turn).toContain('The user is looking at your previous view');
    expect(turn).toContain('- these refs no longer resolve:');
    expect(turn).toContain('  - shop-a:list/items[id="gone"]/price');
    expect(turn).toContain('  - shop-b:list/products[sku="gone"]/price');
    expect(turn).toContain('"declined": true');
    expect(turn).not.toContain('rejected');
  });

  test('a fold-in names the sources that joined the view, beside what changed (task-8.4 decision 12)', () => {
    const joined = buildSynthesisTurn({
      ...base,
      previous: {declined: true, reason: 'x'},
      joined: [{source: 'shop-b', name: 'Shop B'}],
    });
    expect(joined).toContain('asked to include sources that answered after it was made');
    expect(joined).toContain('- these sources joined the view');
    expect(joined).toContain('  - Shop B (shop-b)');
    expect(joined).not.toContain('the sources changed under it');
    expect(joined).not.toContain('nothing named');
    const both = buildSynthesisTurn({
      ...base,
      previous: {declined: true, reason: 'x'},
      joined: [{source: 'shop-b', name: 'Shop B'}],
      changes: {
        absent: [{surface: 'shop-a:list', pointer: '/items[id="gone"]/price'}],
        appeared: [],
        unheld: [],
        repainted: [],
      },
    });
    expect(both).toContain('and the sources changed under it');
    expect(both).toContain('  - shop-a:list/items[id="gone"]/price');
  });

  test('a re-synthesis with nothing named says the sources were repainted', () => {
    const turn = buildSynthesisTurn({
      ...base,
      previous: {declined: true, reason: 'x'},
      changes: {absent: [], appeared: [], unheld: [], repainted: []},
    });
    expect(turn).toContain('- nothing named; the sources were repainted');
  });

  test('a re-synthesis names the entries that appeared, to attach or leave out (task-7.6 decisions 8, 15)', () => {
    const turn = buildSynthesisTurn({
      ...base,
      previous: {declined: true, reason: 'x'},
      changes: {
        absent: [],
        appeared: [{surface: 'circleci:runs', pointer: '/runs[id="r1"]/workflows[id="w2"]'}],
        unheld: [],
        repainted: [],
      },
    });
    expect(turn).toContain('- these entries appeared:');
    expect(turn).toContain('  - circleci:runs/runs[id="r1"]/workflows[id="w2"]');
    expect(turn).toContain(
      'attach each entry that appeared — to a row, into a row’s list, or as a new row when it is the home source’s — or leave it out',
    );
    expect(turn).not.toContain('- these refs no longer resolve:');
  });

  test('a re-synthesis names the sources that painted again unread, to attach or leave out (task-7.9)', () => {
    const turn = buildSynthesisTurn({
      ...base,
      previous: {declined: true, reason: 'x'},
      changes: {absent: [], appeared: [], unheld: [], repainted: ['circleci:run-detail']},
    });
    expect(turn).toContain(
      '- these sources painted again, and your view reads nothing from them:\n  - circleci:run-detail',
    );
    expect(turn).toContain('attach what a source that painted again now carries');
    expect(turn).not.toContain('the sources were repainted');
  });

  test('a re-synthesis names the facts that no longer hold, to re-point, re-evidence or detach (task-7.6 decisions 8, 13)', () => {
    const turn = buildSynthesisTurn({
      ...base,
      previous: {declined: true, reason: 'x'},
      changes: {
        absent: [{surface: 'shop-a:list', pointer: '/items[id="gone"]/price'}],
        appeared: [],
        unheld: [
          {
            path: '/rows/0/match/same branch',
            op: 'equal',
            args: [
              {surface: 'github:prs', pointer: '/prs[number=7]/head'},
              {surface: 'circleci:runs', pointer: '/runs[id="r1"]/branch'},
            ],
          },
        ],
        repainted: [],
      },
    });
    expect(turn).toContain('- these facts no longer hold:');
    expect(turn).toContain(
      '  - /rows/0/match/same branch: equal over github:prs/prs[number=7]/head and circleci:runs/runs[id="r1"]/branch',
    );
    expect(turn).toContain('re-point, re-evidence or detach each fact that no longer holds');
  });
});
