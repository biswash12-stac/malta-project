// Turns the rows of the client's price list (seed data/ASHOK.ods: column A name, column B price in
// euros) into an import plan. Pure: no database. Every row ends up in exactly one bucket, so nothing
// is dropped silently. Client names are kept exactly as written (no spelling fixes, no translation).
import type { OdsRow } from "./ods.js";
import { slugify } from "../../utils/slugify.js";

// Development-only placeholder: the price list has no stock figures. NOT client inventory.
export const DEV_PLACEHOLDER_STOCK = 20;
// Used when a name has no pack size; flagged for the client to clarify.
export const UNKNOWN_UNIT = "1 item";
// Categories that don't exist in the generated catalogue and have no fitting existing category.
export const NEW_CATEGORIES = ["Eggs", "Tea"] as const;

export type PlannedProduct = {
  row: number;
  nameEn: string;
  nameNp: string; // the original name until a translation exists (no translation is invented)
  price: number; // euro cents
  unit: string;
  unitFlagged: boolean;
  category: string;
  alcohol: boolean; // imported hidden (isActive false) pending legal and age-verification review
  slug: string;
};

export type ImportPlan = {
  eligible: PlannedProduct[];
  skippedNoPrice: { row: number; name: string }[];
  skippedNoName: { row: number }[];
  invalidPrice: { row: number; name: string }[];
  excludedTobacco: { row: number; name: string }[];
  duplicatesInSheet: { row: number; name: string; sameAsRow: number }[];
  unmapped: { row: number; name: string }[];
  headerRows: number[];
  footerRows: number; // shop name, address and contact: not products, never imported or printed
};

// Euros as stored in the cell (a decimal string, e.g. "34.659999999999997") to whole cents.
// Refuses anything that isn't a positive amount with at most two decimals.
export const eurosToCents = (value: string | null): number | null => {
  if (value === null || value.trim() === "") return null;
  const euros = Number(value);
  if (!Number.isFinite(euros) || euros <= 0) return null;
  const cents = Math.round(euros * 100);
  return Math.abs(euros * 100 - cents) < 1e-6 ? cents : null;
};

const UNIT_NAMES: Record<string, string> = {
  KG: "kg",
  G: "g",
  LTR: "L",
  L: "L",
  CL: "cl",
  ML: "ml",
};

// The pack size written in the name, e.g. "JW BLACK LABLE 70CL" → "70 cl", "EGGS 1X30" → "1 x 30".
export const unitFromName = (name: string): { unit: string; flagged: boolean } => {
  const sizes = [...name.toUpperCase().matchAll(/(\d+(?:\.\d+)?)\s*(KG|G|LTR|L|CL|ML)\b/g)];
  const size = sizes[sizes.length - 1];
  if (size) return { unit: `${size[1]} ${UNIT_NAMES[size[2]]}`, flagged: false };
  const multi = /(\d+)\s*X\s*(\d+)/i.exec(name);
  if (multi) return { unit: `${multi[1]} x ${multi[2]}`, flagged: false };
  const pieces = /(\d+)\s*PCS\b/i.exec(name);
  if (pieces)
    return { unit: pieces[1] === "1" ? "1 piece" : `${pieces[1]} pieces`, flagged: false };
  return { unit: UNKNOWN_UNIT, flagged: true };
};

// Matches whole keywords. A keyword may run straight into a size ("PICKLE400G"), so the end check is
// "no letter follows" rather than a word boundary.
const words = (alternatives: string) => new RegExp(`\\b(${alternatives})(?![A-Z])`);

const TOBACCO = words("CHESTERFIELD|PALL MALL|MARLBORO|CIGARETTES?|TOBACCO");
const ALCOHOL = words(
  "RUM|VODKA|WHISKY|WHISKEY|GIN|BEER|LAGER|WINE|JAGERMEI?S?TER|JW|JHONN*IE|JOHNNIE|OLD DURBAR|OLD MONK|J&B|JACK DANIELS|CISK|SKOL|SLOL|CARLSBERG|TUBORG|BUDVISER|BUDWEISER|BAVARIA|KING FISSER|KINGFISHER|BICKS|SOLTORO"
);

// Checked in order; the first match wins. Words are as the client writes them (typos included).
const CATEGORY_RULES: [RegExp, string][] = [
  [words("RED ?BULL|REDBULL|MONSTER|HELL"), "Energy Drinks"],
  [words("COCA COLA|SPRITE|7 ?UP|PEPSI|MOUNTAIN|WATER|SAN MICHEAL"), "Soft Drinks"],
  [words("TEA"), "Tea"],
  [words("EGGS?"), "Eggs"],
  [words("WAI WAI|CUR+ENT|RAF+AELO|REF+AELO|PUFF|COOKIES|GOOD DAY|CANDY"), "Snacks"],
  [
    words(
      "RICE|FLOUR|DAL|LENT(?:US|IS|ILS)|PEAS|KERAU|SOYA|URID|CHANA|BE+NS|CHIURA|BASMATI|GOLD STAR|SOOJI|SUJI"
    ),
    "Dried Pantry Goods",
  ],
  [
    words(
      "MASALA|POUDER|POWDER|SEEDS|DHANEYA|JEERA|CHILL[IY]|PAPRIKA|GINGER|GARLIC|METHI|SESAMI|SESAME|DALCHINI|CARDIOMUM|CARDAMOM|HALDI|CLOVES|AJWAIN|JAIFAL|KITCHEN KING|BAKING SODA|P[IO]CKLE|OIL|PEST|PASTE"
    ),
    "Cooking Essentials",
  ],
];

export const categoryFor = (name: string): { category: string; alcohol: boolean } | null => {
  const upper = name.toUpperCase();
  if (ALCOHOL.test(upper)) return { category: "Beer, Wine & Spirits", alcohol: true };
  for (const [rule, category] of CATEGORY_RULES)
    if (rule.test(upper)) return { category, alcohol: false };
  return null;
};

const FOOTER_MARKER = /DAILY MARKET RATE/i;

export const planImport = (rows: OdsRow[]): ImportPlan => {
  const plan: ImportPlan = {
    eligible: [],
    skippedNoPrice: [],
    skippedNoName: [],
    invalidPrice: [],
    excludedTobacco: [],
    duplicatesInSheet: [],
    unmapped: [],
    headerRows: [],
    footerRows: 0,
  };
  const firstRowBySlug = new Map<string, number>();
  let inFooter = false;

  for (const { row, cells } of rows) {
    const name = (cells[0]?.text ?? "").replace(/\s+/g, " ").trim();
    const priceCell = cells[1];
    if (inFooter || FOOTER_MARKER.test(name)) {
      inFooter = true;
      plan.footerRows++;
      continue;
    }
    if (!name && /^price$/i.test(priceCell?.text.trim() ?? "")) {
      plan.headerRows.push(row);
      continue;
    }
    if (!name) {
      plan.skippedNoName.push({ row });
      continue;
    }
    if (TOBACCO.test(name.toUpperCase())) {
      plan.excludedTobacco.push({ row, name });
      continue;
    }
    const hasPrice = priceCell && (priceCell.value !== null || priceCell.text.trim() !== "");
    if (!hasPrice) {
      plan.skippedNoPrice.push({ row, name });
      continue;
    }
    const price = eurosToCents(priceCell.value);
    if (price === null) {
      plan.invalidPrice.push({ row, name });
      continue;
    }
    const slug = slugify(name);
    const sameAsRow = firstRowBySlug.get(slug);
    if (sameAsRow !== undefined) {
      plan.duplicatesInSheet.push({ row, name, sameAsRow });
      continue;
    }
    const mapped = categoryFor(name);
    if (!mapped) {
      plan.unmapped.push({ row, name });
      continue;
    }
    firstRowBySlug.set(slug, row);
    const { unit, flagged } = unitFromName(name);
    plan.eligible.push({
      row,
      nameEn: name,
      nameNp: name,
      price,
      unit,
      unitFlagged: flagged,
      category: mapped.category,
      alcohol: mapped.alcohol,
      slug,
    });
  }
  return plan;
};
