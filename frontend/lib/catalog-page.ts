// Products per shop page. Shared by the server's first page (lib/seo-data.ts) and the browser catalogue
// (components/catalog/ProductCatalog.tsx), so both make the same request and the browser can start from
// the server's result. 12 fills whole rows at 2, 3 and 4 columns.
export const CATALOG_PAGE_SIZE = 12;

// Home page sections, shared the same way (lib/seo-data.ts → getHomeSections, and the section components).
export const HOME_FEATURED_COUNT = 8;
export const HOME_OFFER_COUNT = 8;
export const HOME_CATEGORY_TILES = 7;
