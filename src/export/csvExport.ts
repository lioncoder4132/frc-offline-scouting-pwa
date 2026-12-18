import { GAME_CONFIG } from "../config/gameConfig";
import { sanitizeWireText } from "../protocol/qrWire";
import { sortMasterRecords } from "../state/masterStore";
import type { GameConfig, MatchRecord } from "../types/match";

/** Escape a single cell according to RFC 4180 CSV rules. */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build a complete CSV string whose dynamic columns come straight from config.fields.
 */
export function buildCsvString(
  records: MatchRecord[],
  config: GameConfig = GAME_CONFIG,
): string {
  const headers = [
    "MatchKey",
    "SchemaVersion",
    "MatchNumber",
    "TeamNumber",
    "Alliance",
    "Scouter",
    ...config.fields.map((field) => `${field.phase.toUpperCase()} - ${field.label}`),
    "Notes",
    "UpdatedAtISO",
  ];

  const sorted = sortMasterRecords(records);
  const rows = sorted.map((rec) => {
    const fieldCells = config.fields.map((field) => {
      const val = rec.fields[field.id] ?? field.defaultValue;
      if (field.type === "boolean") {
        return val ? "1" : "0";
      }
      return String(val);
    });

    const cells = [
      rec.matchKey,
      rec.schemaVersion,
      rec.matchNumber,
      rec.teamNumber,
      rec.alliance === "R" ? "Red" : "Blue",
      sanitizeWireText(rec.scouterName),
      ...fieldCells,
      sanitizeWireText(rec.notes),
      new Date(rec.updatedAt).toISOString(),
    ];

    return cells.map(escapeCsvCell).join(",");
  });

  return [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildTimestampSlug(): string {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

export function downloadCsvFile(
  records: MatchRecord[],
  eventLabel = GAME_CONFIG.defaultEventCode,
  config: GameConfig = GAME_CONFIG,
): void {
  const csv = buildCsvString(records, config);
  // Prepend UTF-8 BOM so Excel opens special characters cleanly offline.
  triggerBrowserDownload(
    `frc_scouting_${eventLabel}_${buildTimestampSlug()}.csv`,
    `\uFEFF${csv}`,
    "text/csv;charset=utf-8;",
  );
}

export function buildJsonBackup(records: MatchRecord[]): string {
  return JSON.stringify(sortMasterRecords(records), null, 2);
}

export function downloadJsonBackup(
  records: MatchRecord[],
  eventLabel = GAME_CONFIG.defaultEventCode,
): void {
  triggerBrowserDownload(
    `frc_scouting_backup_${eventLabel}_${buildTimestampSlug()}.json`,
    buildJsonBackup(records),
    "application/json;charset=utf-8;",
  );
}
