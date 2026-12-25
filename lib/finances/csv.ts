import { categorize, key, kinds, parseCents, validDay, type Entry, type Kind, type Rule } from "./model";

function records(input: string): string[][] {
  const rows: string[][] = [];
  let cells: string[] = [], cell = "", quoted = false, closed = false;
  const pushCell = () => {
    cells.push(cell.trim());
    cell = "";
    closed = false;
  };
  const pushRow = () => {
    pushCell();
    if (cells.some(Boolean)) rows.push(cells);
    cells = [];
  };
  const text = input.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      }
      else {
        quoted = false;
        closed = true;
      }
    } else if (ch === ",") pushCell();
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      pushRow();
    }
    else if (ch === '"' && !cell && !closed) quoted = true;
    else if (ch === '"' || (closed && ch.trim())) throw new Error("Invalid CSV quoting. Export the sheet as CSV and try again.");
    else cell += ch;
  }
  if (quoted) throw new Error("A quoted CSV field is incomplete.");
  pushRow();
  return rows;
}

const months = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

function readDay(value: string) {
  // Sheets supplies display text. Build the calendar day without locale or time-zone conversion.
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const named = /^([a-z]{3,9})\s+(\d{1,2}),\s*(\d{4})$/i.exec(value);
  let day = value;
  if (us) {
    day = [us[3], us[1].padStart(2, "0"), us[2].padStart(2, "0")].join("-");
  } else if (named) {
    const name = named[1].toLowerCase();
    const month = months.findIndex(m => name === m || name === m.slice(0, 3)) + 1;
    day = [named[3], String(month).padStart(2, "0"), named[2].padStart(2, "0")].join("-");
  }
  if (!validDay(day)) throw new Error("Use a valid date like 2040-03-06, 3/6/2040 or Mar 6, 2040.");
  return day;
}

const typeAliases = new Map<string, Kind>([
  ["cash withdrawal", "withdrawal"],
  ["atm withdrawal", "withdrawal"],
  ["purchase", "expense"],
  ["debit", "expense"],
  ["debit card purchase", "expense"],
  ["digital card purchase", "expense"],
  ["internal transfer", "transfer"],
]);

function importKind(label: string) {
  const type = key(label);
  return kinds.find(k => k === type) ?? typeAliases.get(type);
}

export interface Preview {
  entries: Entry[];
  issues: string[];
  duplicates: number
}

export function previewCSV(input: string, rules: Rule[], known: Set<string>): Preview {
  if (input.length > 2_000_000) throw new Error("Choose a CSV under 2 MB.");
  const [header = [], ...rows] = records(input);
  if (!rows.length || rows.length > 500) throw new Error("Choose a CSV with 1–500 data rows.");
  return previewRows(header, rows, rules, known);
}

export function previewRows(header: string[], rows: string[][], rules: Rule[], known: Set<string>): Preview {
  const names = header.map(key);
  if (new Set(names).size !== names.length) throw new Error("CSV column names must be unique.");
  for (const name of ["date", "merchant", "type", "amount", "email id"])
    if (!names.includes(name)) throw new Error("Missing CSV column: " + name);
  const seen = new Set(known);
  const result: Preview = { entries: [], issues: [], duplicates: 0 };
  rows.forEach((cells, index) => {
    const field = (name: string) => cells[names.indexOf(name)] ?? "";
    try {
      if (cells.length !== header.length) throw new Error("Column count differs from the header.");
      const email_id = field("email id");
      if (!email_id || email_id.length > 320) throw new Error("Missing or invalid Email ID. Review for manual entry.");
      if (seen.has(email_id)) {
        result.duplicates++;
        return;
      }
      const raw = field("merchant"), notes = field("notes"), category = field("category");
      if (!raw || raw.length > 240) throw new Error("Merchant is missing or too long.");
      if (notes.length > 4000 || category.length > 80) throw new Error("Notes or category exceeds the field limit.");
      const day = readDay(field("date"));
      const type = field("type");
      if (!type.trim()) throw new Error("Missing transaction type. The Type cell is blank.");
      const kind = importKind(type);
      if (!kind) throw new Error("Unknown transaction type. Check the label in the Type column.");
      const cents = Math.abs(parseCents(field("amount"), true));
      if (!cents) throw new Error("Amount must be greater than zero.");
      result.entries.push({ ...categorize(raw, category, rules), day, kind, cents, splits: [], notes, email_id });
      seen.add(email_id);
    } catch (error) {
      result.issues.push("Record " + (index + 1) + " · " + (error instanceof Error ? error.message : "Invalid record."));
    }
  });
  return result;
}
