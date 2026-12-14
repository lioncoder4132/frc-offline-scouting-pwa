import { GAME_CONFIG } from "../config/gameConfig";
import {
  areRecordsDataEqual,
  diffMatchRecords,
  parseWireToMatch,
  serializeMatchToWire,
} from "../protocol/qrWire";
import { loadMasterRecords, saveMasterRecords } from "../storage/localStore";
import type { FieldDiff, MatchRecord } from "../types/match";

export type BannerKind = "idle" | "saved" | "duplicate" | "conflict" | "error";

export interface MasterBanner {
  kind: BannerKind;
  message: string;
}

export interface PendingConflict {
  existing: MatchRecord;
  incoming: MatchRecord;
  diffs: FieldDiff[];
}

export interface MasterState {
  records: MatchRecord[];
  pendingConflict: PendingConflict | null;
  statusBanner: MasterBanner;
}

export type MasterAction =
  | { type: "INGEST_WIRE"; raw: string }
  | { type: "RESOLVE_CONFLICT"; choice: "overwrite" | "keep" }
  | { type: "DELETE_RECORD"; matchKey: string }
  | { type: "CLEAR_ALL_RECORDS" }
  | { type: "IMPORT_JSON_BACKUP"; jsonText: string };

export function createInitialMasterState(): MasterState {
  const records = sortMasterRecords(loadMasterRecords());
  return {
    records,
    pendingConflict: null,
    statusBanner: {
      kind: "idle",
      message:
        records.length > 0
          ? `Ready — ${records.length} match${records.length === 1 ? "" : "es"} loaded from local storage.`
          : "Ready — point a scouter QR code at the webcam or paste a wire string.",
    },
  };
}

export function sortMasterRecords(records: MatchRecord[]): MatchRecord[] {
  return [...records].sort((a, b) => {
    if (a.matchNumber !== b.matchNumber) return a.matchNumber - b.matchNumber;
    if (a.alliance !== b.alliance) return a.alliance.localeCompare(b.alliance);
    return a.teamNumber - b.teamNumber;
  });
}

function formatMatchLabel(record: MatchRecord): string {
  return `Match ${record.matchNumber} - Team ${record.teamNumber}`;
}

export function masterReducer(state: MasterState, action: MasterAction): MasterState {
  switch (action.type) {
    case "INGEST_WIRE": {
      if (state.pendingConflict) {
        return state;
      }
      const parsed = parseWireToMatch(action.raw, GAME_CONFIG);
      if (!parsed.ok) {
        return {
          ...state,
          statusBanner: {
            kind: "error",
            message: `Invalid QR: ${parsed.error}`,
          },
        };
      }

      const incoming = parsed.record;
      const existing = state.records.find((r) => r.matchKey === incoming.matchKey);

      if (!existing) {
        const nextRecords = sortMasterRecords([...state.records, incoming]);
        return {
          ...state,
          records: nextRecords,
          statusBanner: {
            kind: "saved",
            message: `Last Scanned: ${formatMatchLabel(incoming)} (Saved!)`,
          },
        };
      }

      if (areRecordsDataEqual(existing, incoming, GAME_CONFIG)) {
        return {
          ...state,
          statusBanner: {
            kind: "duplicate",
            message: `Already Scanned: ${formatMatchLabel(incoming)} (No Changes)`,
          },
        };
      }

      const diffs = diffMatchRecords(existing, incoming, GAME_CONFIG);
      return {
        ...state,
        pendingConflict: {
          existing,
          incoming,
          diffs,
        },
        statusBanner: {
          kind: "conflict",
          message: `Conflict detected for ${formatMatchLabel(incoming)} — review changes.`,
        },
      };
    }

    case "RESOLVE_CONFLICT": {
      if (!state.pendingConflict) return state;
      const { existing, incoming } = state.pendingConflict;
      if (action.choice === "keep") {
        return {
          ...state,
          pendingConflict: null,
          statusBanner: {
            kind: "duplicate",
            message: `Kept existing record for ${formatMatchLabel(existing)}.`,
          },
        };
      }

      const nextRecords = sortMasterRecords([
        ...state.records.filter((r) => r.matchKey !== incoming.matchKey),
        incoming,
      ]);
      return {
        ...state,
        records: nextRecords,
        pendingConflict: null,
        statusBanner: {
          kind: "saved",
          message: `Updated: ${formatMatchLabel(incoming)} (Overwritten!)`,
        },
      };
    }

    case "DELETE_RECORD": {
      const target = state.records.find((r) => r.matchKey === action.matchKey);
      if (!target) return state;
      const nextRecords = state.records.filter((r) => r.matchKey !== action.matchKey);
      return {
        ...state,
        records: nextRecords,
        statusBanner: {
          kind: "idle",
          message: `Deleted ${formatMatchLabel(target)}.`,
        },
      };
    }

    case "CLEAR_ALL_RECORDS": {
      return {
        ...state,
        records: [],
        pendingConflict: null,
        statusBanner: {
          kind: "idle",
          message: "Cleared all collected matches.",
        },
      };
    }

    case "IMPORT_JSON_BACKUP": {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(action.jsonText);
      } catch {
        return {
          ...state,
          statusBanner: {
            kind: "error",
            message: "JSON Backup Error: File is not valid JSON.",
          },
        };
      }

      if (!Array.isArray(parsedJson)) {
        return {
          ...state,
          statusBanner: {
            kind: "error",
            message: "JSON Backup Error: Expected an array of match records.",
          },
        };
      }

      const byKey = new Map<string, MatchRecord>();
      for (const rec of state.records) {
        byKey.set(rec.matchKey, rec);
      }

      let importedCount = 0;
      let skippedCount = 0;

      for (const candidate of parsedJson) {
        if (!candidate || typeof candidate !== "object") {
          skippedCount++;
          continue;
        }
        const maybeRecord = candidate as MatchRecord;
        // Validate every record through our wire serializer/parser contract.
        try {
          const wire = serializeMatchToWire(maybeRecord, GAME_CONFIG);
          const validated = parseWireToMatch(wire, GAME_CONFIG);
          if (!validated.ok) {
            skippedCount++;
            continue;
          }
          const normalized: MatchRecord = {
            ...validated.record,
            updatedAt:
              typeof maybeRecord.updatedAt === "number" ? maybeRecord.updatedAt : Date.now(),
          };
          const prev = byKey.get(normalized.matchKey);
          if (!prev || normalized.updatedAt >= prev.updatedAt) {
            byKey.set(normalized.matchKey, normalized);
          }
          importedCount++;
        } catch {
          skippedCount++;
        }
      }

      const nextRecords = sortMasterRecords(Array.from(byKey.values()));
      return {
        ...state,
        records: nextRecords,
        statusBanner: {
          kind: importedCount > 0 ? "saved" : "error",
          message:
            importedCount > 0
              ? `Imported ${importedCount} match${importedCount === 1 ? "" : "es"} from JSON backup${skippedCount > 0 ? ` (${skippedCount} skipped)` : ""}.`
              : "No valid match records found in JSON backup.",
        },
      };
    }
  }
}

export function persistingMasterReducer(state: MasterState, action: MasterAction): MasterState {
  const next = masterReducer(state, action);
  if (next.records !== state.records) {
    saveMasterRecords(next.records);
  }
  return next;
}
