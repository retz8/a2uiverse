/**
 * A catalog of plain `HTMLElement` entries, written as the guide to universal components writes its
 * no-Lit example: each element binds itself through `GenericBinder`, and the container makes each
 * child by the tag its entry carries. Each entry gives a tag and defines nothing; the client defines
 * it under a tag of the build's own and writes that tag on the entry.
 *
 * Each element takes its context from the `node` `@a2ui/react` assigns, and from a `context` as
 * well. The helpers of a custom element come from `@a2ui/web_core/universal/host`, as the guide
 * takes them.
 */
import {z} from 'zod';
import {
  Catalog,
  ComponentContext,
  GenericBinder,
  DynamicStringSchema,
  ChildListSchema,
} from '@a2ui/web_core/v1_0';
import {
  dispatchA2uiElementConnected,
  isWebComponentImplementation,
  registerUniversalElement,
} from '@a2ui/web_core/universal/host';
import './stack.css';

export const CATALOG_ID = 'https://example.com/a2uiverse/tag-catalog/v1.0/catalog.json';

/** The figure's colour; a second build of the fixture changes it. */
const ACCENT = '#1f7a4d';

const StatApi = {
  name: 'Stat',
  schema: z.object({label: DynamicStringSchema, value: DynamicStringSchema}),
};
const StackApi = {name: 'Stack', schema: z.object({children: ChildListSchema})};

/** An element bound to its component's context, as the guide binds one, taking it from `node` too. */
class BoundElement extends HTMLElement {
  #binder;
  #subscription;
  #context;

  get context() {
    return this.#context;
  }

  set context(context) {
    this.#context = context;
    this.#bind();
  }

  set node(node) {
    this.context = node?.context;
  }

  connectedCallback() {
    this.#bind();
  }

  disconnectedCallback() {
    this.#unbind();
  }

  #bind() {
    this.#unbind();
    if (!this.#context || !this.isConnected) return;
    this.#binder = new GenericBinder(this.#context, this.constructor.api.schema);
    this.#subscription = this.#binder.subscribe(props => this.render(props));
    this.render(this.#binder.snapshot);
  }

  #unbind() {
    this.#subscription?.unsubscribe();
    this.#binder?.dispose();
    this.#subscription = undefined;
    this.#binder = undefined;
  }
}

/** A leaf in a shadow root, styled through `:host`. */
class StatElement extends BoundElement {
  static api = StatApi;
  #label;
  #value;

  constructor() {
    super();
    const root = this.attachShadow({mode: 'open'});
    const style = document.createElement('style');
    style.textContent = `
      :host { display: block; padding: 8px 12px; border-left: 4px solid ${ACCENT}; }
      .label { display: block; font-size: 0.875rem; }
      .value { display: block; font-size: 1.5rem; font-weight: 700; color: ${ACCENT}; }
    `;
    this.#label = document.createElement('span');
    this.#label.className = 'label';
    this.#value = document.createElement('span');
    this.#value.className = 'value';
    root.append(style, this.#label, this.#value);
  }

  render(props) {
    this.#label.textContent = typeof props.label === 'string' ? props.label : '';
    this.#value.textContent = typeof props.value === 'string' ? props.value : '';
  }
}

/** A container in the light DOM: it marks itself, and makes each child by its entry's tag. */
class StackElement extends BoundElement {
  static api = StackApi;
  #childElements = new Map();

  connectedCallback() {
    this.classList.add('tag-catalog-stack');
    super.connectedCallback();
  }

  render(props) {
    this.replaceChildren(...this.#renderChildren(props.children ?? []));
  }

  #renderChildren(children) {
    const {surface, path} = this.context.dataContext;
    if (!surface) return [];
    const elements = [];
    for (const childRef of children) {
      const childId = typeof childRef === 'string' ? childRef : childRef.id;
      const childPath = typeof childRef === 'string' ? path : childRef.basePath;
      const childKey = `${childId}:${childPath}`;
      const childContext = new ComponentContext(surface, childId, childPath);
      const catalog = childContext.componentModel.catalog ?? surface.defaultCatalog;
      const impl = catalog?.components.get(childContext.componentModel.type);
      if (!impl?.tagName) continue;
      if (isWebComponentImplementation(impl)) registerUniversalElement(impl);
      let el = this.#childElements.get(childKey);
      if (!el || el.localName !== impl.tagName) {
        el = document.createElement(impl.tagName);
        this.#childElements.set(childKey, el);
      }
      el.context = childContext;
      dispatchA2uiElementConnected(el);
      elements.push(el);
    }
    return elements;
  }
}

export const CATALOG = new Catalog(
  CATALOG_ID,
  '1.0',
  [
    {...StatApi, tagName: 'tag-stat', element: StatElement},
    {...StackApi, tagName: 'tag-stack', element: StackElement},
  ],
  [],
);
