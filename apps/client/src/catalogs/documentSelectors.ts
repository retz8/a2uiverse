/**
 * A document selector in a build's stylesheet read as the build's frame (task-23.8 decisions 1 to
 * 5): `:root`, `html` or `body`, wherever it stands in a selector and at any depth of the sheet,
 * becomes the frame the build is drawn in, so a rule aimed at the document lands on the frame and
 * nothing a catalog writes reaches the page.
 *
 * A run of document selectors, `:root.dark` or `html.a body.b`, is written
 * `:where(<frame><state>):is(<run as written>, *)`. The `:where()` matches the frame, each state the
 * run asks — a class, an attribute, a pseudo-class — held when the frame carries it or when the
 * real element the run named does; the `:is()` matches every element and carries the run's own
 * specificity, so the rule keeps its place in the cascade. A selector with no document selector is
 * left as written, its text untouched.
 */

/** Whether a stretch of text might hold a document selector: what the reader parses at all. */
const MIGHT_NAME_THE_DOCUMENT = /:root|html|body/i;

/** The pseudo-classes whose arguments are selectors the reading reaches into. */
const SELECTOR_ARGUMENTS = /^:(is|where|not|has)\($/i;

/** The at-rules whose block holds rules as the block around it does. */
const GROUPING_AT_RULE =
  /^@(media|supports|container|layer|starting-style|document|-moz-document)\b/i;

/** Where a quoted string that opens at `i` ends: past its closing quote, escapes stepped over. */
function endOfString(text: string, i: number): number {
  const quote = text[i];
  let j = i + 1;
  while (j < text.length && text[j] !== quote && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
  return j + 1;
}

/** Where an escape that opens at `i` ends: a hex escape and the one space after it, or one character. */
function endOfEscape(text: string, i: number): number {
  const hex = /^[0-9a-f]{1,6}[ \t\n]?/i.exec(text.slice(i + 1, i + 8));
  return i + 1 + (hex ? hex[0].length : 1);
}

/** Where the bracket or parenthesis that opens at `i` closes: past it, strings and escapes stepped over. */
function endOfGroup(text: string, i: number): number {
  let depth = 0;
  let j = i;
  while (j < text.length) {
    const char = text[j];
    if (char === '\\') j = endOfEscape(text, j);
    else if (char === '"' || char === "'") j = endOfString(text, j);
    else {
      if (char === '(' || char === '[') depth++;
      else if ((char === ')' || char === ']') && --depth === 0) return j + 1;
      j++;
    }
  }
  return j;
}

/** Where an identifier that starts at `i` ends: name characters, escapes and non-ASCII. */
function endOfName(text: string, i: number): number {
  let j = i;
  while (j < text.length) {
    if (text[j] === '\\') j = endOfEscape(text, j);
    else if (/[\w-]/.test(text[j]!) || text.charCodeAt(j) > 0x7f) j++;
    else break;
  }
  return j;
}

/** A selector list split on the commas outside parentheses, brackets and strings, as written. */
export function splitSelectorList(list: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let i = 0;
  while (i < list.length) {
    const char = list[i];
    if (char === '\\') i = endOfEscape(list, i);
    else if (char === '"' || char === "'") i = endOfString(list, i);
    else if (char === '(' || char === '[') i = endOfGroup(list, i);
    else if (char === ',') {
      parts.push(list.slice(start, i));
      start = ++i;
    } else i++;
  }
  parts.push(list.slice(start));
  return parts;
}

/** One complex selector cut into compounds and the combinators between them, each as written. */
type Piece = {compound: string} | {combinator: string};

function piecesOf(selector: string): Piece[] {
  const pieces: Piece[] = [];
  let compound = '';
  let combinator = '';
  const endCompound = () => {
    if (compound === '') return;
    if (combinator !== '' || pieces.length > 0) pieces.push({combinator: combinator || ' '});
    pieces.push({compound});
    compound = '';
    combinator = '';
  };
  let i = 0;
  while (i < selector.length) {
    const char = selector[i]!;
    if (/\s/.test(char) || char === '>' || char === '+' || char === '~') {
      endCompound();
      if (char === ' ' || /\s/.test(char)) {
        if (combinator === '') combinator = ' ';
      } else combinator = char;
      i++;
      continue;
    }
    let end: number;
    if (char === '\\') end = endOfEscape(selector, i);
    else if (char === '"' || char === "'") end = endOfString(selector, i);
    else if (char === '(' || char === '[') end = endOfGroup(selector, i);
    else end = i + 1;
    compound += selector.slice(i, end);
    i = end;
  }
  // A relative selector, inside `:has()`, may open with its combinator.
  if (compound === '' && combinator.trim() !== '') pieces.push({combinator});
  else endCompound();
  return pieces;
}

/** A compound's simple selectors, each as written: a type, a class, an id, an attribute, a pseudo. */
function simplesOf(compound: string): string[] {
  const simples: string[] = [];
  let i = 0;
  while (i < compound.length) {
    const char = compound[i]!;
    let end: number;
    if (char === '[') end = endOfGroup(compound, i);
    else if (char === ':') {
      const colons = compound[i + 1] === ':' ? 2 : 1;
      end = endOfName(compound, i + colons);
      if (compound[end] === '(') end = endOfGroup(compound, end);
    } else if (char === '.' || char === '#') end = endOfName(compound, i + 1);
    else if (char === '*' || char === '&') end = i + 1;
    else end = Math.max(endOfName(compound, i), i + 1);
    // A namespace prefix belongs to the type after it.
    if (compound[end] === '|' && compound[end + 1] !== '=') end = endOfName(compound, end + 1);
    simples.push(compound.slice(i, end));
    i = end;
  }
  return simples;
}

/** The element of the real document a simple selector names: `:root` for `:root` and `html`. */
function documentNamed(simple: string): ':root' | 'body' | undefined {
  const lower = simple.toLowerCase();
  if (lower === ':root' || lower === 'html') return ':root';
  if (lower === 'body') return 'body';
  return undefined;
}

/** A compound aimed at the document, cut into its parts. */
interface DocumentCompound {
  /** The element of the real document it names. */
  named: ':root' | 'body';
  /** The state it asks of that element, as written and as read inside the build. */
  state: string;
  readState: string;
  /** Its compound as written up to its pseudo-element: what carries its specificity. */
  written: string;
  /** Its pseudo-element and what follows it, which stays after the frame. */
  pseudoElement: string;
}

/** A pseudo-element, the four CSS 2 wrote with one colon among them. */
const PSEUDO_ELEMENT = /^(::|:(before|after|first-line|first-letter)$)/i;

/** A compound read as the document's when it names `:root`, `html` or `body`. */
function asDocumentCompound(compound: string, frame: string): DocumentCompound | undefined {
  const simples = simplesOf(compound);
  const at = simples.findIndex(simple => documentNamed(simple) !== undefined);
  if (at < 0) return undefined;
  const pseudo = simples.findIndex(simple => PSEUDO_ELEMENT.test(simple));
  const own = pseudo < 0 ? simples : simples.slice(0, pseudo);
  const rest = own.filter((_, i) => i !== at);
  return {
    named: documentNamed(simples[at]!)!,
    state: rest.join(''),
    readState: rest.map(simple => readSimple(simple, frame)).join(''),
    written: own.join(''),
    pseudoElement: pseudo < 0 ? '' : simples.slice(pseudo).join(''),
  };
}

/** A simple selector with the selectors it takes as arguments read for the build. */
function readSimple(simple: string, frame: string): string {
  const open = simple.indexOf('(');
  if (open < 0 || !SELECTOR_ARGUMENTS.test(simple.slice(0, open + 1))) return simple;
  const inner = simple.slice(open + 1, -1);
  if (!MIGHT_NAME_THE_DOCUMENT.test(inner)) return simple;
  const read = splitSelectorList(inner).map(argument => readSelector(argument, frame));
  return `${simple.slice(0, open + 1)}${read.join(',')})`;
}

/** A run of document compounds written as the frame: the state each asks, and the run's specificity. */
function frameOf(run: DocumentCompound[], combinators: string[], frame: string): string {
  const states = run
    .filter(compound => compound.state !== '')
    .map(({named, state, readState}) => `:is(${readState}, ${named}${state} *)`)
    .join('');
  const written = run.map((compound, i) => (i === 0 ? '' : combinators[i - 1]) + compound.written);
  return `:where(${frame}${states}):is(${written.join('')}, *)${run.at(-1)!.pseudoElement}`;
}

/** Whether a combinator joins two document compounds into one run: a descendant or a child. */
const joinsRun = (combinator: string) => combinator.trim() === '' || combinator.trim() === '>';

/**
 * One complex selector with each document selector in it read as `frame`, and every selector it
 * takes as an argument read the same way; one with none comes back as written.
 */
export function readSelector(selector: string, frame: string): string {
  if (!MIGHT_NAME_THE_DOCUMENT.test(selector)) return selector;
  const lead = /^\s*/.exec(selector)![0];
  const trail = /\s*$/.exec(selector)![0];
  const pieces = piecesOf(selector.trim());
  const out: string[] = [];
  let changed = false;
  let i = 0;
  while (i < pieces.length) {
    const piece = pieces[i]!;
    if ('combinator' in piece) {
      out.push(piece.combinator === ' ' ? ' ' : ` ${piece.combinator.trim()} `);
      i++;
      continue;
    }
    const first = asDocumentCompound(piece.compound, frame);
    if (!first) {
      const read = simplesOf(piece.compound)
        .map(simple => readSimple(simple, frame))
        .join('');
      changed ||= read !== piece.compound;
      out.push(read);
      i++;
      continue;
    }
    const run = [first];
    const combinators: string[] = [];
    let j = i + 1;
    while (run.at(-1)!.pseudoElement === '' && j + 1 < pieces.length) {
      const between = pieces[j]!;
      const next = pieces[j + 1]!;
      if (!('combinator' in between) || !joinsRun(between.combinator) || !('compound' in next))
        break;
      const compound = asDocumentCompound(next.compound, frame);
      if (!compound) break;
      combinators.push(between.combinator.trim() === '' ? ' ' : ' > ');
      run.push(compound);
      j += 2;
    }
    out.push(frameOf(run, combinators, frame));
    changed = true;
    i = j;
  }
  return changed ? lead + out.join('') + trail : selector;
}

/** A selector list with each document selector read as `frame`; one with none comes back as written. */
function readSelectorList(list: string, frame: string): string {
  if (!MIGHT_NAME_THE_DOCUMENT.test(list)) return list;
  const selectors = splitSelectorList(list.replace(/\/\*[\s\S]*?\*\//g, ''));
  const read = selectors.map(selector => readSelector(selector, frame));
  return read.some((selector, i) => selector !== selectors[i]) ? read.join(',') : list;
}

/** An `@scope` prelude with the selectors in its root and its limit read as `frame`. */
function readScopePrelude(prelude: string, frame: string): string {
  let out = '';
  let i = 0;
  while (i < prelude.length) {
    if (prelude[i] === '(') {
      const end = endOfGroup(prelude, i);
      out += `(${readSelectorList(prelude.slice(i + 1, end - 1), frame)})`;
      i = end;
    } else out += prelude[i++];
  }
  return out;
}

/** What a block holds: rules, a style rule's body, or anything else, which is left as written. */
type Block = {holds: 'rules' | 'style'; frame: string} | {holds: 'other'};

/**
 * A rule of a build's sheet — a style rule, or a block of rules at any depth — with each document
 * selector in it read as the build's frame. `frame` matches the frame where the rule sits inside the
 * loader's `@scope`; `root` is the frame's own selector, which stands for it inside a vendor's own
 * `@scope`, where `:scope` is the vendor's root. A rule with no document selector comes back as
 * written.
 */
export function readDocumentAsFrame(rule: string, root: string, frame = ':scope'): string {
  if (!MIGHT_NAME_THE_DOCUMENT.test(rule)) return rule;
  const edits: Array<{start: number; end: number; text: string}> = [];
  const stack: Block[] = [{holds: 'rules', frame}];
  let start = 0;
  let i = 0;
  while (i < rule.length) {
    const char = rule[i];
    if (char === '/' && rule[i + 1] === '*') {
      const end = rule.indexOf('*/', i + 2);
      i = end < 0 ? rule.length : end + 2;
    } else if (char === '"' || char === "'") {
      i = endOfString(rule, i);
    } else if (char === '\\') {
      i = endOfEscape(rule, i);
    } else if (/^url\(\s*[^\s'"]/i.test(rule.slice(i, i + 6))) {
      const end = rule.indexOf(')', i);
      i = end < 0 ? rule.length : end + 1;
    } else if (char === '{') {
      const around = stack.at(-1)!;
      const prelude = rule.slice(start, i);
      const head = prelude.replace(/^(\s|\/\*[\s\S]*?\*\/)+/, '');
      let block: Block = {holds: 'other'};
      if (around.holds !== 'other') {
        if (head.startsWith('@')) {
          if (GROUPING_AT_RULE.test(head)) block = around;
          else if (/^@scope\b/i.test(head)) {
            const read = readScopePrelude(prelude, around.frame);
            if (read !== prelude) edits.push({start, end: i, text: read});
            block = {holds: 'rules', frame: root};
          }
        } else if (!(around.holds === 'style' && head.startsWith('--'))) {
          const read = readSelectorList(prelude, around.frame);
          if (read !== prelude) edits.push({start, end: i, text: read});
          block = {holds: 'style', frame: around.frame};
        }
      }
      stack.push(block);
      start = ++i;
    } else if (char === '}') {
      if (stack.length > 1) stack.pop();
      start = ++i;
    } else if (char === ';') {
      start = ++i;
    } else i++;
  }
  let out = rule;
  for (const {start: from, end, text} of edits.reverse()) {
    out = out.slice(0, from) + text + out.slice(end);
  }
  return out;
}
