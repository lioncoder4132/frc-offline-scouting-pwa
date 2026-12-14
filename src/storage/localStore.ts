import { GAME_CONFIG, createDefaultPointWeights } from "../config/gameConfig";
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

export function getDefaultScouterPrefs(): ScouterPrefs {
  return {
    scouterName: "",
    nextMatchNumber: 1,
    eventCode: GAME_CONFIG.defaultEventCode,
    matchType: GAME_CONFIG.defaultMatchType,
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

export function loadScouterPrefs(): ScouterPrefs {
  const defaults = getDefaultScouterPrefs();
  const parsed = readJson<Partial<ScouterPrefs>>(STORAGE_KEYS.scouterPrefs, {});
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

export function saveScouterPrefs(prefs: ScouterPrefs): void {
  writeJson(STORAGE_KEYS.scouterPrefs, prefs);
}

export function loadScouterHistory(): MatchRecord[] {
  const list = readJson<unknown>(STORAGE_KEYS.scouterHistory, []);
  return Array.isArray(list) ? (list as MatchRecord[]) : [];
}

export function saveScouterHistory(history: MatchRecord[]): void {
  writeJson(STORAGE_KEYS.scouterHistory, history);
}

export function loadScouterSession(): PersistedScouterSession {
  const raw = readJson<Partial<PersistedScouterSession>>(STORAGE_KEYS.scouterSession, {});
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

export function saveScouterSession(session: PersistedScouterSession): void {
  writeJson(STORAGE_KEYS.scouterSession, session);
}

export function loadMasterRecords(): MatchRecord[] {
  const list = readJson<unknown>(STORAGE_KEYS.masterRecords, []);
  return Array.isArray(list) ? (list as MatchRecord[]) : [];
}

export function saveMasterRecords(records: MatchRecord[]): void {
  writeJson(STORAGE_KEYS.masterRecords, records);
}

export function loadPointWeights(config: GameConfig = GAME_CONFIG): PointWeights {
  const defaults = createDefaultPointWeights(config);
  const raw = readJson<Record<string, unknown>>(STORAGE_KEYS.pointWeights, {});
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

export function savePointWeights(weights: PointWeights): void {
  writeJson(STORAGE_KEYS.pointWeights, weights);
}

export function resetPointWeights(config: GameConfig = GAME_CONFIG): PointWeights {
  const defaults = createDefaultPointWeights(config);
  savePointWeights(defaults);
  return defaults;
}
