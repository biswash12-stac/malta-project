import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { startAuthApp } from "./auth-test-app.js";
import type { OdsRow } from "../src/scripts/client-catalog/ods.js";

let t: Awaited<ReturnType<typeof startAuthApp>>;
let plan: typeof import("../src/scripts/client-catalog/ashok-plan.js");
let ods: typeof import("../src/scripts/client-catalog/ods.js");
let importer: typeof import("../src/scripts/client-catalog/import.js");

before(async () => {
  t = await startAuthApp();
  plan = await import("../src/scripts/client-catalog/ashok-plan.js");
  ods = await import("../src/scripts/client-catalog/ods.js");
  importer = await import("../src/scripts/client-catalog/import.js");
});
after(async () => {
  await t.stop();
});

// A one-entry ZIP (content.xml, deflated), i.e. the smallest .ods the reader has to understand.
const makeOds = (contentXml: string) => {
  const name = Buffer.from("content.xml");
  const raw = Buffer.from(contentXml, "utf8");
  const data = deflateRawSync(raw);
  const crc = crc32(raw);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(raw.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const cdOffset = local.length + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, name, data, central, name, end]);
};

const cellXml = (text: string, value?: string) =>
  value === undefined
    ? `<table:table-cell office:value-type="string"><text:p>${text}</text:p></table:table-cell>`
    : `<table:table-cell office:value-type="float" office:value="${value}"><text:p>${text}</text:p></table:table-cell>`;

test("the .ods reader returns real row numbers, decodes entities and expands repeated cells", () => {
  const xml = `<?xml version="1.0"?><office:document-content><office:body><office:spreadsheet>
    <table:table table:name="Sheet1">
      <table:table-row>${`<table:table-cell/>`}${cellXml("PRICE")}</table:table-row>
      <table:table-row>${cellXml("SALT &amp; PEPPER MIX 70 G")}${cellXml("8.49", "8.49")}</table:table-row>
      <table:table-row table:number-rows-repeated="3"><table:table-cell table:number-columns-repeated="2"/></table:table-row>
      <table:table-row>${cellXml("A<text:s/>B")}<table:table-cell table:number-columns-repeated="1020"/></table:table-row>
      <table:table-row table:number-rows-repeated="1048570"><table:table-cell table:number-columns-repeated="1024"/></table:table-row>
    </table:table></office:spreadsheet></office:body></office:document-content>`;
  const rows = ods.readOdsRows(makeOds(xml));
  assert.deepEqual(
    rows.map((r) => r.row),
    [1, 2, 6],
    "empty rows are counted, not returned"
  );
  assert.equal(rows[1].cells[0].text, "SALT & PEPPER MIX 70 G");
  assert.equal(rows[1].cells[1].value, "8.49");
  assert.equal(rows[2].cells[0].text, "A B");
  assert.equal(rows[2].cells.length, 1, "trailing empty cells are dropped");
});

test("euros become exact whole cents, without floating-point drift", () => {
  const cases: [string, number][] = [
    // Synthetic values: the usual binary floating-point artefacts of decimal amounts.
    ["0.30000000000000004", 30],
    ["0.7000000000000001", 70],
    ["1.4000000000000001", 140],
    ["5.6000000000000005", 560],
    ["12.340000000000002", 1234],
    ["0.4", 40],
    ["150", 15000],
    ["7.05", 705],
  ];
  for (const [value, cents] of cases) assert.equal(plan.eurosToCents(value), cents, value);
  for (const bad of [null, "", "0", "-1", "abc", "1.005", "NaN"]) {
    assert.equal(plan.eurosToCents(bad), null, String(bad));
  }
});

test("the unit comes from the pack size in the name; no size means a flagged neutral unit", () => {
  const cases: [string, string, boolean][] = [
    ["SAMPLE WHISKY 70CL", "70 cl", false],
    ["SAMPLE DARK RUM 1 LTR", "1 L", false],
    ["SAMPLE COLA 1.5L", "1.5 L", false],
    ["SAMPLE NO 9 VODKA 70 CL", "70 cl", false],
    ["TEST MANGO PICKLE400G", "400 g", false],
    ["SAMPLE LONG GRAIN RICE 20KG", "20 kg", false],
    ["SAMPLE CUMIN SEEDS 100 G", "100 g", false],
    ["SAMPLE ENERGY DRINK 250ML", "250 ml", false],
    ["FREE RANGE EGGS 1X30", "1 x 30", false],
    ["SAMPLE NOODLES 1PCS", "1 piece", false],
    ["SAMPLE BUTTER COOKIES", "1 item", true],
    ["SAMPLE NOODLES 6+1 FREE", "1 item", true],
  ];
  for (const [name, unit, flagged] of cases) {
    assert.deepEqual(plan.unitFromName(name), { unit, flagged }, name);
  }
});

test("categories follow the rules; alcohol is marked; an unknown product gets no guess", () => {
  const cases: [string, string, boolean][] = [
    // Synthetic names. Each needs one of the rule keywords in ashok-plan.ts; the energy-drink rules
    // only list brand names, so that case uses one of those keywords.
    ["SAMPLE SPICED RUM 70CL", "Beer, Wine & Spirits", true],
    ["TEST LAGER 50 CL", "Beer, Wine & Spirits", true],
    ["HOUSE RED WINE 75CL", "Beer, Wine & Spirits", true],
    ["SAMPLE GIN 70CL", "Beer, Wine & Spirits", true],
    ["MONSTER TEST ENERGY 500ML", "Energy Drinks", false],
    ["SPRING WATER 1X6", "Soft Drinks", false],
    ["SAMPLE BLACK TEA 500G", "Tea", false],
    ["FREE RANGE EGGS 1X12", "Eggs", false],
    ["CHEESE PUFF 100G", "Snacks", false],
    ["SAMPLE LENTIL DAL 1 KG", "Dried Pantry Goods", false],
    ["SAMPLE LONG GRAIN RICE 5KG", "Dried Pantry Goods", false],
    ["SAMPLE CURRY MASALA 100G", "Cooking Essentials", false],
    ["TEST SUNFLOWER OIL 5 L", "Cooking Essentials", false],
    ["SAMPLE GINGER PASTE 200G", "Cooking Essentials", false], // GINGER, not the alcohol keyword GIN
    ["TEST MANGO PICKLE400G", "Cooking Essentials", false], // a keyword running into a size
  ];
  for (const [name, category, alcohol] of cases) {
    assert.deepEqual(plan.categoryFor(name), { category, alcohol }, name);
  }
  assert.equal(plan.categoryFor("MYSTERY PRODUCT"), null);
});

const row = (n: number, name: string, value?: string): OdsRow => ({
  row: n,
  cells: [
    { text: name, value: null, type: name ? "string" : null },
    ...(value === undefined ? [] : [{ text: value, value, type: "float" }]),
  ],
});

test("every row lands in exactly one bucket, and the footer's contact rows are never kept", () => {
  const rows: OdsRow[] = [
    {
      row: 1,
      cells: [
        { text: "", value: null, type: null },
        { text: "PRICE", value: null, type: "string" },
      ],
    },
    // Synthetic rows (no client data): one per bucket, then a footer note and contact rows.
    row(2, "", "9.99"),
    row(3, "SAMPLE DARK RUM 1 LTR", "19.5"),
    row(4, "SAMPLE ROLLING TOBACCO 30G", "7"),
    row(5, "SAMPLE CHICKPEAS CHANA 500G"),
    row(6, "SAMPLE BUTTER COOKIES", "3.25"),
    row(7, "SAMPLE BUTTER COOKIES", "3.25"),
    row(8, "MYSTERY PRODUCT", "1"),
    row(9, "TEST SUNFLOWER OIL 5 L", "4.7499999999999998"),
    row(10, "NOTE: FRESH ITEMS FOLLOW THE DAILY MARKET RATE ON THE DAY OF ORDER"),
    row(11, "SOME SHOP NAME"),
    row(12, "CONTACT NO: +356 0000 0000"),
  ];
  const p = plan.planImport(rows);
  assert.deepEqual(p.headerRows, [1]);
  assert.deepEqual(p.skippedNoName, [{ row: 2 }]);
  assert.deepEqual(
    p.excludedTobacco.map((x) => x.row),
    [4]
  );
  assert.deepEqual(
    p.skippedNoPrice.map((x) => x.row),
    [5]
  );
  assert.deepEqual(p.duplicatesInSheet, [{ row: 7, name: "SAMPLE BUTTER COOKIES", sameAsRow: 6 }]);
  assert.deepEqual(
    p.unmapped.map((x) => x.row),
    [8]
  );
  assert.equal(p.footerRows, 3, "the note and everything after it");
  assert.deepEqual(
    p.eligible.map((x) => x.row),
    [3, 6, 9]
  );

  const rum = p.eligible[0];
  assert.equal(rum.nameEn, "SAMPLE DARK RUM 1 LTR", "the name exactly as written in the sheet");
  assert.equal(rum.nameNp, "SAMPLE DARK RUM 1 LTR", "no invented translation");
  assert.equal(rum.price, 1950);
  assert.equal(rum.alcohol, true);
  assert.equal(p.eligible[2].price, 475, "€4.75 is 475 cents");
  const all = [...p.eligible.map((x) => x.nameEn), ...p.skippedNoPrice.map((x) => x.name)];
  assert.ok(!all.some((n) => /CONTACT|SHOP NAME/.test(n)), "contact rows are never kept");
});

test("import: inserts once, hides alcohol, uses placeholder stock, and never touches generated products", async () => {
  const { seedDevCatalog } = await import("../src/scripts/dev-catalog/seed-dev-catalog.js");
  const { ProductModel } = await import("../src/modules/products/product.model.js");
  const { CategoryModel } = await import("../src/modules/categories/category.model.js");
  await seedDevCatalog();
  // "Mustard Oil 1 L" is a product of the generated development catalogue (our own data).
  const generatedOil = await ProductModel.findOne({ slug: "mustard-oil-1-l" }).lean();
  const countBefore = await ProductModel.countDocuments();

  const p = plan.planImport([
    row(3, "SAMPLE DARK RUM 1 LTR", "19.5"),
    row(4, "SAMPLE BLACK TEA 500G", "3.8999999999999999"),
    row(5, "FREE RANGE EGGS 1X30", "5.75"),
    row(6, "SAMPLE BUTTER COOKIES", "3.25"),
    row(7, "MUSTARD OIL 1 L", "4.7499999999999998"),
  ]);
  const first = await importer.importClientCatalog(p);
  assert.deepEqual(first.categoriesCreated.sort(), ["Eggs", "Tea"]);
  assert.equal(first.inserted, 4);
  assert.equal(first.insertedHiddenAlcohol, 1);
  assert.deepEqual(first.conflictsWithGenerated, [
    { row: 7, name: "MUSTARD OIL 1 L", existing: "Mustard Oil 1 L" },
  ]);
  assert.deepEqual(first.failed, []);

  const oilNow = await ProductModel.findOne({ slug: "mustard-oil-1-l" }).lean();
  assert.equal(String(oilNow?._id), String(generatedOil?._id));
  assert.equal(oilNow?.price, generatedOil?.price, "the generated product keeps its price");
  assert.equal(oilNow?.nameEn, "Mustard Oil 1 L");

  const rum = await ProductModel.findOne({ slug: "sample-dark-rum-1-ltr" }).lean();
  assert.equal(rum?.isActive, false, "alcohol is hidden from the shop until reviewed");
  assert.equal(rum?.price, 1950);
  assert.equal(rum?.stock, plan.DEV_PLACEHOLDER_STOCK);
  const tea = await ProductModel.findOne({ slug: "sample-black-tea-500g" }).lean();
  assert.equal(tea?.price, 390);
  assert.equal(tea?.isActive, true);
  assert.equal(tea?.unit, "500 g");
  const cookies = await ProductModel.findOne({ slug: "sample-butter-cookies" }).lean();
  assert.equal(cookies?.unit, "1 item");
  assert.equal(
    String(cookies?.category),
    String((await CategoryModel.findOne({ slug: "snacks" }))?._id)
  );
  assert.equal(await ProductModel.countDocuments(), countBefore + 4);

  // A re-run inserts nothing and leaves changed stock and prices alone.
  await ProductModel.updateOne({ slug: "sample-black-tea-500g" }, { $set: { stock: 3 } });
  const second = await importer.importClientCatalog(p);
  assert.equal(second.inserted, 0);
  assert.equal(second.alreadyPresent, 4);
  assert.deepEqual(second.categoriesCreated, []);
  assert.equal((await ProductModel.findOne({ slug: "sample-black-tea-500g" }).lean())?.stock, 3);
  assert.equal(await ProductModel.countDocuments(), countBefore + 4);

  assert.deepEqual([...importer.clientSlugs(p)].sort(), [
    "free-range-eggs-1x30",
    "mustard-oil-1-l",
    "sample-black-tea-500g",
    "sample-butter-cookies",
    "sample-dark-rum-1-ltr",
  ]);
});
