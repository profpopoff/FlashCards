import { NewCardInput } from "@/data/types";

export type BulkImportRow = NewCardInput & { tagNames: string[] };

export type BulkImportResult = {
  rows: BulkImportRow[];
  skipped: number;
};

function splitLine(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  return trimmed.split("\\").map((part) => part.trim());
}

function isHeader(fields: string[]) {
  const normalized = fields.map((field) => field.toLowerCase());
  return normalized[0] === "word" || (normalized.includes("word") && normalized.includes("translation"));
}

/** Parse paste lines: `word \ pronunciation \ translation \ tag \ tag` (pronunciation and tags optional). */
export function parseBulkImport(text: string): BulkImportResult {
  const lines = text.split(/\r?\n/);
  const rows: BulkImportRow[] = [];
  let skipped = 0;
  let sawHeader = false;

  for (const line of lines) {
    if (!line.trim()) continue;
    const fields = splitLine(line);
    if (fields.length === 0) continue;
    if (!sawHeader && isHeader(fields)) {
      sawHeader = true;
      continue;
    }

    const word = fields[0] ?? "";
    let pronunciation = "";
    let translation = "";
    let tagNames: string[] = [];

    // Positional:
    // 2 → word \ translation
    // 3 → word \ pronunciation \ translation
    // 4+ → word \ pronunciation \ translation \ tag \ tag…
    // Skip pronunciation with an empty slot: word \\ translation \ tag
    if (fields.length === 2) {
      translation = fields[1] ?? "";
    } else if (fields.length === 3) {
      pronunciation = fields[1] ?? "";
      translation = fields[2] ?? "";
    } else {
      pronunciation = fields[1] ?? "";
      translation = fields[2] ?? "";
      tagNames = fields
        .slice(3)
        .map((name) => name.trim())
        .filter(Boolean);
    }

    if (!word.trim() || !translation.trim()) {
      skipped += 1;
      continue;
    }

    rows.push({
      word: word.trim(),
      pronunciation: pronunciation.trim(),
      translation: translation.trim(),
      tagIds: [],
      tagNames,
    });
  }

  return { rows, skipped };
}
