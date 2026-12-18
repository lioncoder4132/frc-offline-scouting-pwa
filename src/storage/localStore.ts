import { GAME_CONFIG, createDefaultPointWeights, getSchemaId } from "../config/gameConfig";
import type { Alliance, GameConfig, MatchRecord, MatchType, PointWeights } from "../types/match";

export const STORAGE_KEYS = {
  scouterSession: "frc_scout_v1_scouter_session",
  scouterPrefs: "frc_scout_v1_scouter_prefs",
  scouterHistory: "frc_scout_v1_scouter_history",
  masterRecords: "frc_scout_v1_master_records",
  pointWeights: "frc_scout_v1_point_weights",
} as const;

export type ScouterScreen = "prematch" | "active" | "qr";

export interface ScouterPrefs {
  scouterName: string;
  nextMatchNumber: number;
  eventCode: string;
  matchType: MatchType;
  lastAlliance: Alliance;
}

export interface PersistedScouterSession {
  screen: ScouterScreen;
  activeDraft: MatchRecord | null;
  editingOriginalKey: string | null;
  selectedQrKey: string | null;
}

export function getScopedStorageKey(baseKey: string, schemaId?: string): string {
  const id = schemaId?.trim();
  if (!id || id === "2026-rebuilt" || id === "default") {
    return baseKey;
  }
  return `${baseKey}__${id}`;
}

export function getDefaultScouterPrefs(config: GameConfig = GAME_CONFIG): ScouterPrefs {
  return {
    scouterName: "",
    nextMatchNumber: 1,
    eventCode: config.defaultEventCode,
    matchType: config.defaultMatchType,
    lastAlliance: "R",
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function readJson<T>(key: string, fallback: T): T {
  const storage = getSafeStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson<T>(key: string, value: T): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors cleanly without crashing match UI
  }
}

export function loadScouterPrefs(config: GameConfig = GAME_CONFIG): ScouterPrefs {
  const defaults = getDefaultScouterPrefs(config);
  const key = getScopedStorageKey(STORAGE_KEYS.scouterPrefs, getSchemaId(config));
  const parsed = readJson<Partial<ScouterPrefs>>(key, {});
  return {
    scouterName: typeof parsed.scouterName === "string" ? parsed.scouterName : defaults.scouterName,
    nextMatchNumber:
      typeof parsed.nextMatchNumber === "number" && parsed.nextMatchNumber >= 1
        ? Math.trunc(parsed.nextMatchNumber)
        : defaults.nextMatchNumber,
    eventCode:
      typeof parsed.eventCode === "string" && parsed.eventCode.trim()
        ? parsed.eventCode
        : defaults.eventCode,
    matchType:
      parsed.matchType === "qm" || parsed.matchType === "p" || parsed.matchType === "sf"
        ? parsed.matchType
        : defaults.matchType,
    lastAlliance:
      parsed.lastAlliance === "R" || parsed.lastAlliance === "B"
        ? parsed.lastAlliance
        : defaults.lastAlliance,
  };
}

export function saveScouterPrefs(prefs: ScouterPrefs, config: GameConfig = GAME_CONFIG): void {
  const key = getScopedStorageKey(STORAGE_KEYS.scouterPrefs, getSchemaId(config));
  writeJson(key, prefs);
}

export function loadScouterHistory(config: GameConfig = GAME_CONFIG): MatchRecord[] {
  const key = getScopedStorageKey(STORAGE_KEYS.scouterHistory, getSchemaId(config));
  const list = readJson<unknown>(key, []);
  return Array.isArray(list) ? (list as MatchRecord[]) : [];
}

export function saveScouterHistory(history: MatchRecord[], config: GameConfig = GAME_CONFIG): void {
  const key = getScopedStorageKey(STORAGE_KEYS.scouterHistory, getSchemaId(config));
  writeJson(key, history);
}

export function loadScouterSession(config: GameConfig = GAME_CONFIG): PersistedScouterSession {
  const key = getScopedStorageKey(STORAGE_KEYS.scouterSession, getSchemaId(config));
  const raw = readJson<Partial<PersistedScouterSession>>(key, {});
  const screen: ScouterScreen =
    raw.screen === "prematch" || raw.screen === "active" || raw.screen === "qr"
      ? raw.screen
      : "prematch";
  return {
    screen,
    activeDraft: raw.activeDraft ?? null,
    editingOriginalKey: typeof raw.editingOriginalKey === "string" ? raw.editingOriginalKey : null,
    selectedQrKey: typeof raw.selectedQrKey === "string" ? raw.selectedQrKey : null,
  };
}

export function saveScouterSession(
  session: PersistedScouterSession,
  config: GameConfig = GAME_CONFIG,
): void {
  const key = getScopedStorageKey(STORAGE_KEYS.scouterSession, getSchemaId(config));
  writeJson(key, session);
}

export function loadMasterRecords(config: GameConfig = GAME_CONFIG): MatchRecord[] {
  const key = getScopedStorageKey(STORAGE_KEYS.masterRecords, getSchemaId(config));
  const list = readJson<unknown>(key, []);
  return Array.isArray(list) ? (list as MatchRecord[]) : [];
}

export function saveMasterRecords(records: MatchRecord[], config: GameConfig = GAME_CONFIG): void {
  const key = getScopedStorageKey(STORAGE_KEYS.masterRecords, getSchemaId(config));
  writeJson(key, records);
}

export function loadPointWeights(config: GameConfig = GAME_CONFIG): PointWeights {
  const defaults = createDefaultPointWeights(config);
  const key = getScopedStorageKey(STORAGE_KEYS.pointWeights, getSchemaId(config));
  const raw = readJson<Record<string, unknown>>(key, {});
  const merged: PointWeights = {};

  for (const field of config.fields) {
    const defVal = defaults[field.id];
    const savedVal = raw[field.id];

    if (field.type === "select") {
      const defMap = (typeof defVal === "object" && defVal !== null ? defVal : {}) as Record<string, number>;
      const savedMap = (typeof savedVal === "object" && savedVal !== null ? savedVal : {}) as Record<string, unknown>;
      const nextMap: Record<string, number> = {};
      for (const opt of field.options ?? []) {
        const candidate = savedMap[opt];
        nextMap[opt] =
          typeof candidate === "number" && Number.isFinite(candidate)
            ? candidate
            : (defMap[opt] ?? 0);
      }
      merged[field.id] = nextMap;
    } else {
      merged[field.id] =
        typeof savedVal === "number" && Number.isFinite(savedVal)
          ? savedVal
          : (typeof defVal === "number" ? defVal : 0);
    }
  }

  return merged;
}

export function savePointWeights(weights: PointWeights, config: GameConfig = GAME_CONFIG): void {
  const key = getScopedStorageKey(STORAGE_KEYS.pointWeights, getSchemaId(config));
  writeJson(key, weights);
}

export function resetPointWeights(config: GameConfig = GAME_CONFIG): PointWeights {
  const defaults = createDefaultPointWeights(config);
  savePointWeights(defaults, config);
  return defaults;
}
