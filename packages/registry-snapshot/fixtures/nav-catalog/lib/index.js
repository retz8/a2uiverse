/**
 * The navigation fixture (task-23.5 decision 5): a catalog of plain `HTMLElement` entries whose
 * containers draw their children inside their own shadow roots, so a container inside a container
 * gives a shadow root inside a shadow root. `Panel`'s shadow root is open and `Sealed`'s closed;
 * `Line` draws its text inside an open shadow root of its own. Each element gives its `node` back,
 * and a container makes each child by the tag its entry carries and gives it its `node`, read from
 * the container's own props. Each entry gives a tag and defines nothing; the client defines it under
 * a tag of the build's own and writes that tag on the entry.
 */
import {z} from 'zod';
import {
  Catalog,
  ChildListSchema,
  DynamicStringSchema,
  ResolvedBinding,
  effect,
  getValue,
  isComponentNode,
  isWebComponentImplementation,
  registerUniversalElement,
} from '@a2ui/web_core/v1_0';

export const CATALOG_ID = 'https://example.com/a2uiverse/nav-catalog/v1.0/catalog.json';

const PanelApi = {
  name: 'Panel',
  schema: z.object({heading: DynamicStringSchema.optional(), children: ChildListSchema}),
};
const SealedApi = {name: 'Sealed', schema: z.object({children: ChildListSchema})};
const LineApi = {name: 'Line', schema: z.object({text: DynamicStringSchema})};

/** A prop as text: a string as it is, anything else empty. */
function textOf(prop) {
  const value = prop instanceof ResolvedBinding ? prop.value : prop;
  return typeof value === 'string' ? value : '';
}

/** A child list prop's nodes, leaving out a child still on its way or already let go. */
function childrenOf(prop) {
  const value = prop instanceof ResolvedBinding ? prop.value : prop;
  if (!Array.isArray(value)) return [];
  return value.filter(child => isComponentNode(child) && !child.isPlaceholder && !child.disposed);
}

/** A shadow root of `mode` on `host`, holding its own style. */
function shadowOf(host, mode, css) {
  const root = host.attachShadow({mode});
  const style = document.createElement('style');
  style.textContent = css;
  root.append(style);
  return root;
}

/** An element bound to its node: it draws the node's props whenever they change, while connected. */
class BoundElement extends HTMLElement {
  #node;
  #stop;

  get node() {
    return this.#node;
  }

  set node(node) {
    this.#node = node;
    this.#bind();
  }

  connectedCallback() {
    this.#bind();
  }

  disconnectedCallback() {
    this.#stop?.();
    this.#stop = undefined;
  }

  #bind() {
    this.#stop?.();
    this.#stop = undefined;
    const node = this.#node;
    if (!node || !this.isConnected) return;
    this.#stop = effect(() => this.render(getValue(node.props)));
  }
}

/** A container: it draws each child, made by its entry's tag and given its node, into `into`. */
class ContainerElement extends BoundElement {
  #elements = new Map();

  drawChildren(into, children) {
    const active = new Set();
    const drawn = [];
    for (const child of childrenOf(children)) {
      const impl = child.impl;
      if (!impl?.tagName) continue;
      if (isWebComponentImplementation(impl)) registerUniversalElement(impl);
      active.add(child.instanceId);
      let element = this.#elements.get(child.instanceId);
      if (!element || element.localName !== impl.tagName) {
        element = document.createElement(impl.tagName);
        this.#elements.set(child.instanceId, element);
      }
      element.node = child;
      drawn.push(element);
    }
    for (const key of [...this.#elements.keys()]) {
      if (!active.has(key)) this.#elements.delete(key);
    }
    // In place: an element kept across a render is never detached.
    let cursor = into.firstChild;
    for (const element of drawn) {
      if (cursor === element) cursor = cursor.nextSibling;
      else into.insertBefore(element, cursor);
    }
    while (cursor) {
      const stale = cursor;
      cursor = cursor.nextSibling;
      stale.remove();
    }
  }
}

/** A container whose children are drawn inside its own open shadow root, under its heading. */
class PanelElement extends ContainerElement {
  static api = PanelApi;
  #heading;
  #body;

  constructor() {
    super();
    const root = shadowOf(
      this,
      'open',
      `:host { display: block; }
       h3 { margin: 0 0 8px; font-size: 1rem; }
       h3:empty { display: none; }
       .body { display: flex; flex-direction: column; gap: 8px; }`,
    );
    this.#heading = document.createElement('h3');
    this.#body = document.createElement('div');
    this.#body.className = 'body';
    root.append(this.#heading, this.#body);
  }

  render(props) {
    this.#heading.textContent = textOf(props.heading);
    this.drawChildren(this.#body, props.children);
  }
}

/** A container whose children are drawn inside its own closed shadow root. */
class SealedElement extends ContainerElement {
  static api = SealedApi;
  #body;

  constructor() {
    super();
    const root = shadowOf(
      this,
      'closed',
      `:host { display: block; padding: 8px; border: 1px dashed #888; }
       .body { display: flex; flex-direction: column; gap: 8px; }`,
    );
    this.#body = document.createElement('div');
    this.#body.className = 'body';
    root.append(this.#body);
  }

  render(props) {
    this.drawChildren(this.#body, props.children);
  }
}

/** One line of text, drawn inside its own open shadow root. */
class LineElement extends BoundElement {
  static api = LineApi;
  #text;

  constructor() {
    super();
    const root = shadowOf(this, 'open', ':host { display: block; padding: 4px 0; }');
    this.#text = document.createElement('span');
    this.#text.className = 'text';
    root.append(this.#text);
  }

  render(props) {
    this.#text.textContent = textOf(props.text);
  }
}

export const CATALOG = new Catalog(
  CATALOG_ID,
  '1.0',
  [
    {...PanelApi, tagName: 'nav-panel', element: PanelElement},
    {...SealedApi, tagName: 'nav-sealed', element: SealedElement},
    {...LineApi, tagName: 'nav-line', element: LineElement},
  ],
  [],
);
