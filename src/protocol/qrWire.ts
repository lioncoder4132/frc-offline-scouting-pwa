import { GAME_CONFIG, getSchemaId, getWireSchemaHeader } from "../config/gameConfig";
import type {
  Alliance,
  FieldDiff,
  FieldValue,
  GameConfig,
  GameFieldConfig,
  MatchRecord,
  ParseResult,
} from "../types/match";

export const MAX_NOTES_LENGTH = 150;

/**
 * Strip pipe delimiters and line breaks while preserving spaces as the user types.
 */
export function sanitizeLiveInput(input: string): string {
  return input.replace(/[|\r\n]/g, " ");
}

/**
 * Normalize text for pipe-delimited QR wire encoding and CSV export.
 */
export function sanitizeWireText(input: string): string {
  return input.replace(/[|\r\n]+/g, " ").trim();
}

export function extractWireSchemaHeader(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("CFG1|")) return null;
  const firstPipe = trimmed.indexOf("|");
  if (firstPipe <= 0) return null;
  const header = trimmed.slice(0, firstPipe).trim();
  return header || null;
}

export function isWireHeaderCompatible(header: string, config: GameConfig = GAME_CONFIG): boolean {
  const expected = getWireSchemaHeader(config);
  if (header === expected) return true;
  const id = getSchemaId(config);
  if (
    (id === "2026-rebuilt" || id === "default") &&
    config.schemaVersion === "v1" &&
    (header === "v1" || header === "2026-rebuilt:v1")
  ) {
    return true;
  }
  return false;
}

function encodeFieldValue(field: GameFieldConfig, raw: FieldValue | undefined): string {
  const value = raw === undefined ? field.defaultValue : raw;
  switch (field.type) {
    case "boolean":
      return value ? "1" : "0";
    case "counter": {
      const num = typeof value === "number" ? value : Number(value);
      const min = field.min ?? 0;
      const clamped = Number.isFinite(num) ? Math.trunc(num) : min;
      return String(field.max !== undefined ? Math.min(field.max, Math.max(min, clamped)) : Math.max(min, clamped));
    }
    case "select": {
      const str = sanitizeWireText(String(value));
      if (field.options && field.options.includes(str)) {
        return str;
      }
      return String(field.defaultValue);
    }
  }
}

function decodeFieldValue(
  field: GameFieldConfig,
  segment: string,
): { ok: true; value: FieldValue } | { ok: false; error: string } {
  switch (field.type) {
    case "boolean": {
      if (segment === "1") return { ok: true, value: true };
      if (segment === "0") return { ok: true, value: false };
      return { ok: false, error: `Invalid boolean value "${segment}" for ${field.label}` };
    }
    case "counter": {
      if (!/^-?\d+$/.test(segment)) {
        return { ok: false, error: `Invalid integer "${segment}" for ${field.label}` };
      }
      const parsed = Number.parseInt(segment, 10);
      const min = field.min ?? 0;
      if (parsed < min) {
        return { ok: false, error: `${field.label} (${parsed}) is below minimum ${min}` };
      }
      if (field.max !== undefined && parsed > field.max) {
        return { ok: false, error: `${field.label} (${parsed}) exceeds maximum ${field.max}` };
      }
      return { ok: true, value: parsed };
    }
    case "select": {
      if (field.options && !field.options.includes(segment)) {
        return { ok: false, error: `Invalid option "${segment}" for ${field.label}` };
      }
      return { ok: true, value: segment };
    }
  }
}

/**
 * Encode a MatchRecord into the compact pipe-delimited QR wire string.
 * Order: schemaHeader|matchKey|scouterName|matchNumber|teamNumber|alliance|<...fields>|notes
 */
export function serializeMatchToWire(
  record: MatchRecord,
  config: GameConfig = GAME_CONFIG,
): string {
  const headerSegments = [
    getWireSchemaHeader(config),
    sanitizeWireText(record.matchKey),
    sanitizeWireText(record.scouterName) || "Anon",
    String(Math.trunc(record.matchNumber)),
    String(Math.trunc(record.teamNumber)),
    record.alliance,
  ];
  const fieldSegments = config.fields.map((field) =>
    encodeFieldValue(field, record.fields[field.id]),
  );
  const notesSegment = sanitizeWireText(record.notes);

  return [...headerSegments, ...fieldSegments, notesSegment].join("|");
}

/**
 * Decode and validate a scanned or pasted QR wire string into a MatchRecord.
 */
export function parseWireToMatch(
  raw: string,
  config: GameConfig = GAME_CONFIG,
): ParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Empty QR payload." };
  }

  const parts = trimmed.split("|");
  const expectedHeader = getWireSchemaHeader(config);
  const schemaVersion = parts[0] ?? "";

  if (!isWireHeaderCompatible(schemaVersion, config)) {
    return {
      ok: false,
      error: `Schema mismatch: expected "${expectedHeader}", got "${schemaVersion || "empty"}".`,
    };
  }

  const expectedCount = 6 + config.fields.length + 1;
  if (parts.length !== expectedCount) {
    return {
      ok: false,
      error: `Expected ${expectedCount} pipe-separated segments, got ${parts.length}.`,
    };
  }

  const [
    ,
    matchKey = "",
    scouterName = "",
    matchNumStr = "",
    teamNumStr = "",
    allianceRaw = "",
  ] = parts;

  if (!matchKey.trim()) {
    return { ok: false, error: "Missing matchKey." };
  }

  if (!/^\d+$/.test(matchNumStr)) {
    return { ok: false, error: `Invalid match number "${matchNumStr}".` };
  }
  const matchNumber = Number.parseInt(matchNumStr, 10);
  if (matchNumber <= 0) {
    return { ok: false, error: `Match number must be positive (got ${matchNumber}).` };
  }

  if (!/^\d+$/.test(teamNumStr)) {
    return { ok: false, error: `Invalid team number "${teamNumStr}".` };
  }
  const teamNumber = Number.parseInt(teamNumStr, 10);
  if (teamNumber <= 0) {
    return { ok: false, error: `Team number must be positive (got ${teamNumber}).` };
  }

  if (allianceRaw !== "R" && allianceRaw !== "B") {
    return { ok: false, error: `Invalid alliance "${allianceRaw}". Expected "R" or "B".` };
  }
  const alliance: Alliance = allianceRaw;

  const fields: Record<string, FieldValue> = {};
  for (let i = 0; i < config.fields.length; i++) {
    const field = config.fields[i]!;
    const segment = parts[6 + i] ?? "";
    const decoded = decodeFieldValue(field, segment);
    if (!decoded.ok) {
      return decoded;
    }
    fields[field.id] = decoded.value;
  }

  const notes = sanitizeWireText(parts[6 + config.fields.length] ?? "");

  return {
    ok: true,
    record: {
      schemaVersion,
      matchKey: matchKey.trim(),
      scouterName: scouterName.trim() || "Anon",
      matchNumber,
      teamNumber,
      alliance,
      fields,
      notes,
      updatedAt: Date.now(),
    },
  };
}

/** Compare two records by their wire payload (ignoring local updatedAt timestamps). */
export function areRecordsDataEqual(
  a: MatchRecord,
  b: MatchRecord,
  config: GameConfig = GAME_CONFIG,
): boolean {
  return serializeMatchToWire(a, config) === serializeMatchToWire(b, config);
}

function formatDiffValue(value: FieldValue | undefined, field?: GameFieldConfig): string {
  if (field?.type === "boolean") {
    return value ? "Yes" : "No";
  }
  return String(value ?? "");
}

/** Return a list of human-readable field differences between two records sharing a matchKey. */
export function diffMatchRecords(
  existing: MatchRecord,
  incoming: MatchRecord,
  config: GameConfig = GAME_CONFIG,
): FieldDiff[] {
  const diffs: FieldDiff[] = [];

  if (existing.scouterName !== incoming.scouterName) {
    diffs.push({
      fieldId: "scouterName",
      label: "Scouter",
      existingValue: existing.scouterName,
      incomingValue: incoming.scouterName,
    });
  }
  if (existing.alliance !== incoming.alliance) {
    diffs.push({
      fieldId: "alliance",
      label: "Alliance",
      existingValue: existing.alliance === "R" ? "Red" : "Blue",
      incomingValue: incoming.alliance === "R" ? "Red" : "Blue",
    });
  }
  if (existing.matchNumber !== incoming.matchNumber) {
    diffs.push({
      fieldId: "matchNumber",
      label: "Match #",
      existingValue: String(existing.matchNumber),
      incomingValue: String(incoming.matchNumber),
    });
  }
  if (existing.teamNumber !== incoming.teamNumber) {
    diffs.push({
      fieldId: "teamNumber",
      label: "Team #",
      existingValue: String(existing.teamNumber),
      incomingValue: String(incoming.teamNumber),
    });
  }

  for (const field of config.fields) {
    const oldVal = existing.fields[field.id] ?? field.defaultValue;
    const newVal = incoming.fields[field.id] ?? field.defaultValue;
    if (oldVal !== newVal) {
      diffs.push({
        fieldId: field.id,
        label: `${field.phase.toUpperCase()} — ${field.label}`,
        existingValue: formatDiffValue(oldVal, field),
        incomingValue: formatDiffValue(newVal, field),
      });
    }
  }

  const oldNotes = sanitizeWireText(existing.notes);
  const newNotes = sanitizeWireText(incoming.notes);
  if (oldNotes !== newNotes) {
    diffs.push({
      fieldId: "notes",
      label: "Notes",
      existingValue: oldNotes || "(empty)",
      incomingValue: newNotes || "(empty)",
    });
  }

  return diffs;
}
