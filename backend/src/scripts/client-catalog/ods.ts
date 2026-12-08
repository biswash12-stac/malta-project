// Minimal, read-only reader for an OpenDocument spreadsheet (.ods): enough to read the cell grid of
// a plain client price list without adding a dependency. Handles stored and deflated ZIP entries,
// repeated rows/columns, and the XML entities used in cell text.
import { inflateRawSync } from "node:zlib";

export type OdsCell = { text: string; value: string | null; type: string | null };

// Reads one file out of a ZIP archive using its central directory.
export const readZipEntry = (zip: Buffer, name: string): Buffer => {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("Not a ZIP file (no end-of-directory record)");
  const entries = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let i = 0; i < entries; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("Corrupt ZIP central directory");
    const method = zip.readUInt16LE(p + 10);
    const compressedSize = zip.readUInt32LE(p + 20);
    const nameLength = zip.readUInt16LE(p + 28);
    const extraLength = zip.readUInt16LE(p + 30);
    const commentLength = zip.readUInt16LE(p + 32);
    const localHeader = zip.readUInt32LE(p + 42);
    const entryName = zip.toString("utf8", p + 46, p + 46 + nameLength);
    if (entryName === name) {
      const localNameLength = zip.readUInt16LE(localHeader + 26);
      const localExtraLength = zip.readUInt16LE(localHeader + 28);
      const start = localHeader + 30 + localNameLength + localExtraLength;
      const data = zip.subarray(start, start + compressedSize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data);
      throw new Error(`Unsupported ZIP compression method ${method}`);
    }
    p += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`${name} not found in the archive`);
};

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

const attr = (tag: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1] ?? null;

// Text of one cell: paragraphs joined by newlines, <text:s/> as spaces, other tags dropped.
const cellText = (inner: string) =>
  [...inner.matchAll(/<text:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:p>)/g)]
    .map(([, p = ""]) =>
      decode(
        p
          .replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/g, (_, c?: string) =>
            " ".repeat(Number(c ?? 1))
          )
          .replace(/<text:tab\s*\/>/g, "\t")
          .replace(/<[^>]+>/g, "")
      )
    )
    .join("\n");

export type OdsRow = { row: number; cells: OdsCell[] };

// The non-empty rows of the first sheet with their real row numbers (1-based, as the spreadsheet
// shows them, counting repeated rows). Trailing empty cells are dropped.
export const readOdsRows = (ods: Buffer): OdsRow[] => {
  const xml = readZipEntry(ods, "content.xml").toString("utf8");
  const table = /<table:table\b[\s\S]*?<\/table:table>/.exec(xml)?.[0];
  if (!table) throw new Error("The spreadsheet has no sheet");
  const rows: OdsRow[] = [];
  let rowNumber = 0;
  for (const [, rowTag, rowInner = ""] of table.matchAll(
    /(<table:table-row\b[^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g
  )) {
    const cells: OdsCell[] = [];
    for (const [, cellTag, inner = ""] of rowInner.matchAll(
      /(<table:(?:covered-)?table-cell\b[^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g
    )) {
      const cell = {
        text: cellText(inner),
        value: attr(cellTag, "office:value"),
        type: attr(cellTag, "office:value-type"),
      };
      const repeat = Math.min(Number(attr(cellTag, "table:number-columns-repeated") ?? 1), 64);
      for (let i = 0; i < repeat; i++) cells.push(cell);
    }
    while (cells.length && !cells[cells.length - 1].text && cells[cells.length - 1].value === null)
      cells.pop();
    const repeatRows = Number(attr(rowTag, "table:number-rows-repeated") ?? 1);
    if (cells.length) {
      // A repeated non-empty row is the same content on several rows; capped to stay small.
      for (let i = 0; i < Math.min(repeatRows, 1000); i++)
        rows.push({ row: rowNumber + i + 1, cells });
    }
    rowNumber += repeatRows;
  }
  return rows;
};
