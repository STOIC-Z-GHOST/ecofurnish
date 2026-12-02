// Reading and writing product CSV files. Pure functions with no database and
// no browser APIs, so the import screen (in the browser) and the import action
// (on the server) share exactly the same rules.

export interface ImportRow {
  /** Line number in the file (the header is line 1), for error messages. */
  line: number;
  name: string;
  // undefined = the cell was empty: a new product gets a default, an existing
  // product keeps what it already has.
  description?: string;
  price?: string;
  stock?: number;
  category?: string;
  rooms?: string[];
  plasticWeightKg?: string;
  featured?: boolean;
  discountPercent?: number;
  discountReason?: string;
  /** A web link (https://...) or a file name such as chair.jpg. */
  image?: string;
  /** More photos, separated by | in the file. */
  extraImages?: string[];
  /** Problems found while reading the row. A row with problems is not imported. */
  errors: string[];
}

export const CSV_HEADERS = [
  "name",
  "description",
  "price",
  "stock",
  "category",
  "rooms",
  "plastic_weight_kg",
  "featured",
  "discount_percent",
  "discount_reason",
  "image",
  "extra_images",
] as const;

export const MAX_IMPORT_ROWS = 300;

// Other spellings people use in their spreadsheet headers.
const ALIASES: Record<string, (typeof CSV_HEADERS)[number]> = {
  title: "name",
  product: "name",
  productname: "name",
  desc: "description",
  cost: "price",
  amount: "price",
  qty: "stock",
  quantity: "stock",
  inventory: "stock",
  room: "rooms",
  plasticweight: "plastic_weight_kg",
  plasticweightkg: "plastic_weight_kg",
  plastic: "plastic_weight_kg",
  kg: "plastic_weight_kg",
  discount: "discount_percent",
  discountpercent: "discount_percent",
  discountreason: "discount_reason",
  photo: "image",
  picture: "image",
  imageurl: "image",
  imagelink: "image",
  cover: "image",
  extraimages: "extra_images",
  photos: "extra_images",
  images: "extra_images",
  gallery: "extra_images",
  featured: "featured",
};

function normalizeHeader(raw: string): (typeof CSV_HEADERS)[number] | null {
  const key = raw.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const direct = CSV_HEADERS.find((h) => h.replace(/_/g, "") === key);
  if (direct) return direct;
  return ALIASES[key] ?? null;
}

/**
 * Splits CSV text into rows of cells. Handles quoted cells (with commas, line
 * breaks and "" for a quote inside), a leading byte-order mark, Windows line
 * endings, and semicolon-separated files (Excel in some regions).
 */
export function parseCsv(input: string): string[][] {
  let text = input.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  text = "";
  // Drop rows that are completely empty (blank lines at the end, etc.).
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const YES = new Set(["yes", "y", "true", "1", "x", "featured"]);
const NO = new Set(["no", "n", "false", "0", ""]);

/** Turns the parsed table into import rows, checking each cell as it goes. */
export function toImportRows(table: string[][]): { rows: ImportRow[]; problems: string[] } {
  const problems: string[] = [];
  if (table.length === 0) return { rows: [], problems: ["The file is empty."] };

  const header = table[0].map(normalizeHeader);
  if (!header.includes("name")) {
    return { rows: [], problems: ['The first line must be a header row with at least a "name" column.'] };
  }
  const unknown = table[0].filter((_, i) => header[i] === null && table[0][i].trim() !== "");
  if (unknown.length) problems.push(`Ignoring columns this importer does not know: ${unknown.join(", ")}.`);

  const dataLines = table.slice(1);
  if (dataLines.length > MAX_IMPORT_ROWS) {
    problems.push(`Only the first ${MAX_IMPORT_ROWS} products are imported at a time (this file has ${dataLines.length}). Import the rest in a second file.`);
  }

  const rows: ImportRow[] = dataLines.slice(0, MAX_IMPORT_ROWS).map((cells, index) => {
    const get = (col: (typeof CSV_HEADERS)[number]) => {
      const i = header.indexOf(col);
      return i >= 0 ? (cells[i] ?? "").trim() : "";
    };
    const row: ImportRow = { line: index + 2, name: get("name"), errors: [] };
    if (!row.name) row.errors.push("name is empty");
    if (row.name.length > 120) row.errors.push("name is longer than 120 characters");

    const description = get("description");
    if (description) {
      if (description.length > 1500) row.errors.push("description is longer than 1500 characters");
      row.description = description;
    }

    const price = get("price").replace(/[,\s]/g, "").replace(/^(br|etb)/i, "");
    if (price) {
      if (!/^\d{1,9}(\.\d{1,2})?$/.test(price)) row.errors.push(`price "${get("price")}" must be a number like 4500 or 4500.00`);
      else row.price = price;
    }

    const stock = get("stock");
    if (stock) {
      if (!/^\d{1,6}$/.test(stock)) row.errors.push(`stock "${stock}" must be a whole number of 0 or more`);
      else row.stock = Number(stock);
    }

    const category = get("category");
    if (category) {
      if (category.length > 60) row.errors.push("category is longer than 60 characters");
      else row.category = category;
    }

    const rooms = get("rooms");
    if (rooms) row.rooms = rooms.split(/[|;]/).map((r) => r.trim()).filter(Boolean).slice(0, 12);

    const kg = get("plastic_weight_kg");
    if (kg) {
      if (!/^\d{1,4}(\.\d{1,2})?$/.test(kg)) row.errors.push(`plastic_weight_kg "${kg}" must be a number like 2.5`);
      else row.plasticWeightKg = kg;
    }

    const featured = get("featured").toLowerCase();
    if (featured !== "") {
      if (YES.has(featured)) row.featured = true;
      else if (NO.has(featured)) row.featured = false;
      else row.errors.push(`featured "${featured}" must be yes or no`);
    }

    const discount = get("discount_percent").replace(/%$/, "");
    if (discount) {
      if (!/^\d{1,2}$/.test(discount)) row.errors.push(`discount_percent "${discount}" must be a whole number from 0 to 99`);
      else row.discountPercent = Number(discount);
    }

    const reason = get("discount_reason");
    if (reason) {
      if (reason.length > 120) row.errors.push("discount_reason is longer than 120 characters");
      else row.discountReason = reason;
    }

    const image = get("image");
    if (image) row.image = image;
    const extra = get("extra_images");
    if (extra) {
      row.extraImages = extra.split("|").map((x) => x.trim()).filter(Boolean);
      if (row.extraImages.length > 7) row.errors.push("extra_images has more than 7 photos");
    }
    return row;
  });

  // The same name twice in one file would import it twice.
  const seen = new Map<string, number>();
  for (const row of rows) {
    const key = row.name.toLowerCase();
    if (!key) continue;
    const first = seen.get(key);
    if (first !== undefined) row.errors.push(`"${row.name}" is also on line ${first}`);
    else seen.set(key, row.line);
  }
  return { rows, problems };
}

function quote(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** A CSV for the given products, in the same columns the importer reads. */
export function productsToCsv(
  items: {
    name: string;
    description: string | null;
    price: string;
    stock: number;
    category: string;
    rooms: string[];
    plasticWeightKg: string;
    featured: boolean;
    discountPercent: number;
    discountReason: string | null;
    imageUrl: string | null;
    images: string[];
  }[]
): string {
  const lines = [CSV_HEADERS.join(",")];
  for (const p of items) {
    lines.push(
      [
        p.name,
        p.description ?? "",
        p.price,
        String(p.stock),
        p.category,
        (p.rooms ?? []).join("|"),
        p.plasticWeightKg,
        p.featured ? "yes" : "no",
        p.discountPercent ? String(p.discountPercent) : "",
        p.discountReason ?? "",
        p.imageUrl ?? "",
        (p.images ?? []).join("|"),
      ]
        .map(quote)
        .join(",")
    );
  }
  return lines.join("\r\n") + "\r\n";
}

/** A small example file people can fill in. */
export const CSV_TEMPLATE = [
  CSV_HEADERS.join(","),
  'Oak Side Table,"A small oak side table, hand finished.",3200,12,Tables,Living Room|Bedroom,1.8,no,,,oak-side-table.jpg,',
  "Garden Bench,Weather resistant bench for the yard.,6000,5,Benches,,3.5,yes,10,Opening week,https://example.com/photos/bench.jpg,bench-2.jpg|bench-3.jpg",
].join("\r\n") + "\r\n";
