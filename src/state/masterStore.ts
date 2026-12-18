import { GAME_CONFIG } from "../config/gameConfig";
import { findSchemaByWireHeader, getSchemaDisplayName } from "../config/schemaRegistry";
import {
  areRecordsDataEqual,
  diffMatchRecords,
  extractWireSchemaHeader,
  isWireHeaderCompatible,
  parseWireToMatch,
  serializeMatchToWire,
} from "../protocol/qrWire";
import { loadMasterRecords, saveMasterRecords } from "../storage/localStore";
import type { FieldDiff, GameConfig, MatchRecord } from "../types/match";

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

export interface SchemaMismatchInfo {
  incomingHeader: string;
  matchedSchema: GameConfig | null;
  rawWire: string;
}

export interface ScanLogEntry {
  id: string;
  at: number;
  kind: Exclude<BannerKind, "idle">;
  label: string;
  detail: string;
  matchKey?: string;
}

export interface BurstStats {
  saved: number;
  duplicate: number;
  conflict: number;
  error: number;
}

export interface MasterState {
  config: GameConfig;
  records: MatchRecord[];
  pendingConflict: PendingConflict | null;
  schemaMismatch: SchemaMismatchInfo | null;
  statusBanner: MasterBanner;
  burstStats: BurstStats;
  recentScans: ScanLogEntry[];
}

export type MasterAction =
  | { type: "INGEST_WIRE"; raw: string; availableSchemas?: readonly GameConfig[] }
  | { type: "RESOLVE_CONFLICT"; choice: "overwrite" | "keep" }
  | { type: "DELETE_RECORD"; matchKey: string }
  | { type: "CLEAR_ALL_RECORDS" }
  | { type: "IMPORT_JSON_BACKUP"; jsonText: string }
  | { type: "SWITCH_SCHEMA"; config: GameConfig }
  | { type: "RESET_BURST_STATS" }
  | { type: "CLEAR_SCHEMA_MISMATCH" }
  | { type: "SET_BANNER"; banner: MasterBanner };

const EMPTY_BURST_STATS: BurstStats = {
  saved: 0,
  duplicate: 0,
  conflict: 0,
  error: 0,
};

export function createInitialMasterState(config: GameConfig = GAME_CONFIG): MasterState {
  const records = sortMasterRecords(loadMasterRecords(config));
  return {
    config,
    records,
    pendingConflict: null,
    schemaMismatch: null,
    statusBanner: {
      kind: "idle",
      message:
        records.length > 0
          ? `Ready — ${records.length} match${records.length === 1 ? "" : "es"} loaded from local storage.`
          : "Ready — point a scouter QR code at the webcam or paste a wire string.",
    },
    burstStats: { ...EMPTY_BURST_STATS },
    recentScans: [],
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

function appendScanLog(
  prevLog: ScanLogEntry[],
  entry: Omit<ScanLogEntry, "id" | "at">,
): ScanLogEntry[] {
  const now = Date.now();
  const latest = prevLog[0];
  if (
    latest &&
    entry.kind === "duplicate" &&
    latest.kind === "duplicate" &&
    entry.matchKey &&
    latest.matchKey === entry.matchKey
  ) {
    return [{ ...latest, at: now, detail: entry.detail }, ...prevLog.slice(1)];
  }
  const nextEntry: ScanLogEntry = {
    ...entry,
    id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
    at: now,
  };
  return [nextEntry, ...prevLog].slice(0, 15);
}

export function masterReducer(state: MasterState, action: MasterAction): MasterState {
  switch (action.type) {
    case "SWITCH_SCHEMA": {
      return createInitialMasterState(action.config);
    }

    case "RESET_BURST_STATS": {
      return {
        ...state,
        burstStats: { ...EMPTY_BURST_STATS },
        recentScans: [],
      };
    }

    case "CLEAR_SCHEMA_MISMATCH": {
      return {
        ...state,
        schemaMismatch: null,
      };
    }

    case "SET_BANNER": {
      return {
        ...state,
        statusBanner: action.banner,
      };
    }

    case "INGEST_WIRE": {
      if (state.pendingConflict) {
        return state;
      }
      const parsed = parseWireToMatch(action.raw, state.config);
      if (!parsed.ok) {
        const incomingHeader = extractWireSchemaHeader(action.raw);
        const isSchemaMismatch =
          incomingHeader !== null && !isWireHeaderCompatible(incomingHeader, state.config);

        if (isSchemaMismatch) {
          const matchedSchema = findSchemaByWireHeader(
            incomingHeader,
            action.availableSchemas ?? [],
          );
          const activeName = getSchemaDisplayName(state.config);
          const message = matchedSchema
            ? `Wrong Game Schema: QR is for "${getSchemaDisplayName(matchedSchema)}", active schema is "${activeName}".`
            : `Unknown Game Schema "${incomingHeader}". Import its JSON or Config QR first.`;

          return {
            ...state,
            schemaMismatch: {
              incomingHeader,
              matchedSchema,
              rawWire: action.raw,
            },
            statusBanner: {
              kind: "error",
              message,
            },
            burstStats: {
              ...state.burstStats,
              error: state.burstStats.error + 1,
            },
            recentScans: appendScanLog(state.recentScans, {
              kind: "error",
              label: `Schema: ${incomingHeader}`,
              detail: matchedSchema
                ? `Needs ${getSchemaDisplayName(matchedSchema)}`
                : "Unknown schema",
            }),
          };
        }

        return {
          ...state,
          schemaMismatch: null,
          statusBanner: {
            kind: "error",
            message: `Invalid QR: ${parsed.error}`,
          },
          burstStats: {
            ...state.burstStats,
            error: state.burstStats.error + 1,
          },
          recentScans: appendScanLog(state.recentScans, {
            kind: "error",
            label: "Invalid QR",
            detail: parsed.error,
          }),
        };
      }

      const incoming = parsed.record;
      const existing = state.records.find((r) => r.matchKey === incoming.matchKey);

      if (!existing) {
        const nextRecords = sortMasterRecords([...state.records, incoming]);
        return {
          ...state,
          records: nextRecords,
          schemaMismatch: null,
          statusBanner: {
            kind: "saved",
            message: `Last Scanned: ${formatMatchLabel(incoming)} (Saved!)`,
          },
          burstStats: {
            ...state.burstStats,
            saved: state.burstStats.saved + 1,
          },
          recentScans: appendScanLog(state.recentScans, {
            kind: "saved",
            label: `M${incoming.matchNumber} · #${incoming.teamNumber}`,
            detail: "Saved",
            matchKey: incoming.matchKey,
          }),
        };
      }

      if (areRecordsDataEqual(existing, incoming, state.config)) {
        return {
          ...state,
          schemaMismatch: null,
          statusBanner: {
            kind: "duplicate",
            message: `Already Scanned: ${formatMatchLabel(incoming)} (No Changes)`,
          },
          burstStats: {
            ...state.burstStats,
            duplicate: state.burstStats.duplicate + 1,
          },
          recentScans: appendScanLog(state.recentScans, {
            kind: "duplicate",
            label: `M${incoming.matchNumber} · #${incoming.teamNumber}`,
            detail: "Duplicate",
            matchKey: incoming.matchKey,
          }),
        };
      }

      const diffs = diffMatchRecords(existing, incoming, state.config);
      return {
        ...state,
        schemaMismatch: null,
        pendingConflict: {
          existing,
          incoming,
          diffs,
        },
        statusBanner: {
          kind: "conflict",
          message: `Conflict detected for ${formatMatchLabel(incoming)} — review changes.`,
        },
        burstStats: {
          ...state.burstStats,
          conflict: state.burstStats.conflict + 1,
        },
        recentScans: appendScanLog(state.recentScans, {
          kind: "conflict",
          label: `M${incoming.matchNumber} · #${incoming.teamNumber}`,
          detail: "Conflict",
          matchKey: incoming.matchKey,
        }),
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
        schemaMismatch: null,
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
          const wire = serializeMatchToWire(maybeRecord, state.config);
          const validated = parseWireToMatch(wire, state.config);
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
        schemaMismatch: null,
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
  if (next.records !== state.records && next.config === state.config) {
    saveMasterRecords(next.records, next.config);
  }
  return next;
}
