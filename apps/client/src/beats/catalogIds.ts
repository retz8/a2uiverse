/**
 * The vendor catalog ids the hand-authored beats paint in — fixture data, as the recorded beats
 * carry their catalog ids in their JSON. The client compiles no vendor catalog in (phase-11
 * decision 1): a replay finds these catalogs through the loader, from the registry or its snapshot.
 */
export const GITHUB_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/github/github-catalog/catalogs/v1.0/catalog.json';
export const SHOP_A_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/mocks/shop-a/shop-a-catalog/catalogs/v1.0/catalog.json';
export const SHOP_B_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/mocks/shop-b/shop-b-catalog/catalogs/v1.0/catalog.json';
/** The tag fixture's catalog, and its twin's, which gives the same tags (task-23.1 decision 10). */
export const TAG_CATALOG_ID = 'https://example.com/a2uiverse/tag-catalog/v1.0/catalog.json';
export const TAG_TWIN_CATALOG_ID = 'https://example.com/a2uiverse/tag-twin/v1.0/catalog.json';
/** Florin's catalog, the exchange rates app's, made as custom elements in Angular (task-23.2). */
export const RATES_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/rates/rates-catalog/catalogs/v1.0/catalog.json';
/** Redletter's catalog, the public holidays app's, made as custom elements in Svelte (task-23.3). */
export const HOLIDAYS_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/holidays/holidays-catalog/catalogs/v1.0/catalog.json';
/** Gazetteer's catalog, the places to see app's, made as custom elements in Vue (task-23.4). */
export const PLACES_CATALOG_ID =
  'https://github.com/retz8/a2uiverse-apps/blob/main/places/places-catalog/catalogs/v1.0/catalog.json';
/** The navigation fixture's catalog, its containers drawing in shadow roots (task-23.5 decision 5). */
export const NAV_CATALOG_ID = 'https://example.com/a2uiverse/nav-catalog/v1.0/catalog.json';
