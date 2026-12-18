import {
  GAME_CONFIG,
  buildMatchKey,
  createDefaultFields,
  getWireSchemaHeader,
} from "../config/gameConfig";
import { MAX_NOTES_LENGTH, sanitizeLiveInput, sanitizeWireText } from "../protocol/qrWire";
import {
  type ScouterPrefs,
  type ScouterScreen,
  loadScouterHistory,
  loadScouterPrefs,
  loadScouterSession,
  saveScouterHistory,
  saveScouterPrefs,
  saveScouterSession,
} from "../storage/localStore";
import type { Alliance, FieldValue, GameConfig, MatchRecord, MatchType } from "../types/match";

export interface UndoEntry {
  kind: "field" | "notes";
  fields: Record<string, FieldValue>;
  notes: string;
}

export interface ScouterState {
  config: GameConfig;
  screen: ScouterScreen;
  prefs: ScouterPrefs;
  activeDraft: MatchRecord | null;
  editingOriginalKey: string | null;
  undoStack: UndoEntry[];
  history: MatchRecord[];
  selectedQrKey: string | null;
}

export type ScouterAction =
  | { type: "UPDATE_PREFS"; patch: Partial<ScouterPrefs> }
  | {
      type: "START_MATCH";
      payload: {
        scouterName: string;
        matchNumber: number;
        teamNumber: number;
        alliance: Alliance;
        eventCode: string;
        matchType: MatchType;
      };
    }
  | { type: "SET_FIELD_VALUE"; fieldId: string; value: FieldValue }
  | { type: "ADJUST_COUNTER"; fieldId: string; delta: number }
  | { type: "TOGGLE_BOOLEAN"; fieldId: string }
  | { type: "SET_NOTES"; notes: string }
  | { type: "UNDO" }
  | { type: "BACK_TO_SETUP" }
  | { type: "DISCARD_DRAFT" }
  | { type: "FINISH_MATCH" }
  | { type: "SELECT_HISTORY_QR"; matchKey: string }
  | { type: "EDIT_HISTORY_MATCH"; matchKey: string }
  | { type: "DELETE_HISTORY_MATCH"; matchKey: string }
  | { type: "MARK_HISTORY_SYNCED"; matchKeys: string[]; synced: boolean }
  | { type: "OPEN_HISTORY_SCREEN" }
  | { type: "START_NEXT_MATCH" }
  | { type: "SWITCH_SCHEMA"; config: GameConfig };

export function createInitialScouterState(config: GameConfig = GAME_CONFIG): ScouterState {
  const prefs = loadScouterPrefs(config);
  const history = loadScouterHistory(config);
  const session = loadScouterSession(config);

  let screen = session.screen;
  if (screen === "active" && !session.activeDraft) {
    screen = "prematch";
  }
  if (screen === "qr" && history.length === 0) {
    screen = "prematch";
  }

  const selectedQrKey =
    session.selectedQrKey && history.some((m) => m.matchKey === session.selectedQrKey)
      ? session.selectedQrKey
      : history[0]?.matchKey ?? null;

  return {
    config,
    screen,
    prefs,
    activeDraft: session.activeDraft,
    editingOriginalKey: session.editingOriginalKey,
    undoStack: [],
    history,
    selectedQrKey,
  };
}

export function persistScouterState(state: ScouterState): void {
  saveScouterPrefs(state.prefs, state.config);
  saveScouterHistory(state.history, state.config);
  saveScouterSession(
    {
      screen: state.screen,
      activeDraft: state.activeDraft,
      editingOriginalKey: state.editingOriginalKey,
      selectedQrKey: state.selectedQrKey,
    },
    state.config,
  );
}

function pushUndoEntry(
  stack: UndoEntry[],
  draft: MatchRecord,
  kind: UndoEntry["kind"],
): UndoEntry[] {
  // Coalesce consecutive notes keystrokes into a single undo step.
  if (kind === "notes" && stack.length > 0 && stack[stack.length - 1]?.kind === "notes") {
    return stack;
  }
  return [
    ...stack,
    {
      kind,
      fields: { ...draft.fields },
      notes: draft.notes,
    },
  ];
}

export function scouterReducer(state: ScouterState, action: ScouterAction): ScouterState {
  switch (action.type) {
    case "SWITCH_SCHEMA": {
      if (state.activeDraft) {
        return state;
      }
      return createInitialScouterState(action.config);
    }

    case "UPDATE_PREFS": {
      return {
        ...state,
        prefs: { ...state.prefs, ...action.patch },
      };
    }

    case "START_MATCH": {
      const { scouterName, matchNumber, teamNumber, alliance, eventCode, matchType } =
        action.payload;
      const cleanName = sanitizeLiveInput(scouterName).trim();
      const matchKey = buildMatchKey(eventCode, matchType, matchNumber, teamNumber);
      const wireHeader = getWireSchemaHeader(state.config);

      const nextPrefs: ScouterPrefs = {
        ...state.prefs,
        scouterName: cleanName,
        eventCode: eventCode.trim() || state.config.defaultEventCode,
        matchType,
        lastAlliance: alliance,
      };

      const nextDraft: MatchRecord = state.activeDraft
        ? {
            ...state.activeDraft,
            schemaVersion: wireHeader,
            matchKey,
            scouterName: cleanName || "Anon",
            matchNumber,
            teamNumber,
            alliance,
            updatedAt: Date.now(),
          }
        : {
            schemaVersion: wireHeader,
            matchKey,
            scouterName: cleanName || "Anon",
            matchNumber,
            teamNumber,
            alliance,
            fields: createDefaultFields(state.config),
            notes: "",
            updatedAt: Date.now(),
            synced: false,
          };

      return {
        ...state,
        screen: "active",
        prefs: nextPrefs,
        activeDraft: nextDraft,
      };
    }

    case "SET_FIELD_VALUE": {
      if (!state.activeDraft) return state;
      const currentVal = state.activeDraft.fields[action.fieldId];
      if (currentVal === action.value) return state;

      return {
        ...state,
        undoStack: pushUndoEntry(state.undoStack, state.activeDraft, "field"),
        activeDraft: {
          ...state.activeDraft,
          fields: {
            ...state.activeDraft.fields,
            [action.fieldId]: action.value,
          },
          updatedAt: Date.now(),
        },
      };
    }

    case "ADJUST_COUNTER": {
      if (!state.activeDraft) return state;
      const fieldCfg = state.config.fields.find((f) => f.id === action.fieldId);
      if (!fieldCfg || fieldCfg.type !== "counter") return state;

      const currentRaw = state.activeDraft.fields[action.fieldId];
      const current = typeof currentRaw === "number" ? currentRaw : Number(fieldCfg.defaultValue);
      const min = fieldCfg.min ?? 0;
      let next = current + action.delta;
      if (next < min) next = min;
      if (fieldCfg.max !== undefined && next > fieldCfg.max) next = fieldCfg.max;
      if (next === current) return state;

      return {
        ...state,
        undoStack: pushUndoEntry(state.undoStack, state.activeDraft, "field"),
        activeDraft: {
          ...state.activeDraft,
          fields: {
            ...state.activeDraft.fields,
            [action.fieldId]: next,
          },
          updatedAt: Date.now(),
        },
      };
    }

    case "TOGGLE_BOOLEAN": {
      if (!state.activeDraft) return state;
      const current = Boolean(state.activeDraft.fields[action.fieldId]);
      return {
        ...state,
        undoStack: pushUndoEntry(state.undoStack, state.activeDraft, "field"),
        activeDraft: {
          ...state.activeDraft,
          fields: {
            ...state.activeDraft.fields,
            [action.fieldId]: !current,
          },
          updatedAt: Date.now(),
        },
      };
    }

    case "SET_NOTES": {
      if (!state.activeDraft) return state;
      const sanitized = sanitizeLiveInput(action.notes).slice(0, MAX_NOTES_LENGTH);
      if (sanitized === state.activeDraft.notes) return state;
      return {
        ...state,
        undoStack: pushUndoEntry(state.undoStack, state.activeDraft, "notes"),
        activeDraft: {
          ...state.activeDraft,
          notes: sanitized,
          updatedAt: Date.now(),
        },
      };
    }

    case "UNDO": {
      if (!state.activeDraft || state.undoStack.length === 0) return state;
      const previous = state.undoStack[state.undoStack.length - 1]!;
      return {
        ...state,
        undoStack: state.undoStack.slice(0, -1),
        activeDraft: {
          ...state.activeDraft,
          fields: { ...previous.fields },
          notes: previous.notes,
          updatedAt: Date.now(),
        },
      };
    }

    case "BACK_TO_SETUP": {
      return {
        ...state,
        screen: "prematch",
      };
    }

    case "DISCARD_DRAFT": {
      return {
        ...state,
        screen: "prematch",
        activeDraft: null,
        editingOriginalKey: null,
        undoStack: [],
      };
    }

    case "FINISH_MATCH": {
      if (!state.activeDraft) return state;
      const finalized: MatchRecord = {
        ...state.activeDraft,
        schemaVersion: getWireSchemaHeader(state.config),
        scouterName: sanitizeWireText(state.activeDraft.scouterName) || "Anon",
        notes: sanitizeWireText(state.activeDraft.notes).slice(0, MAX_NOTES_LENGTH),
        updatedAt: Date.now(),
        synced: false,
      };

      const replaceKey = state.editingOriginalKey ?? finalized.matchKey;
      const filtered = state.history.filter(
        (item) => item.matchKey !== replaceKey && item.matchKey !== finalized.matchKey,
      );
      const nextHistory = [finalized, ...filtered];

      const shouldAutoIncrement = !state.editingOriginalKey;
      const nextMatchNumber = shouldAutoIncrement
        ? Math.max(state.prefs.nextMatchNumber, finalized.matchNumber + 1)
        : state.prefs.nextMatchNumber;

      return {
        ...state,
        screen: "qr",
        prefs: {
          ...state.prefs,
          nextMatchNumber,
        },
        activeDraft: null,
        editingOriginalKey: null,
        undoStack: [],
        history: nextHistory,
        selectedQrKey: finalized.matchKey,
      };
    }

    case "SELECT_HISTORY_QR": {
      return {
        ...state,
        selectedQrKey: action.matchKey,
      };
    }

    case "EDIT_HISTORY_MATCH": {
      const target = state.history.find((m) => m.matchKey === action.matchKey);
      if (!target) return state;
      return {
        ...state,
        screen: "active",
        activeDraft: {
          ...target,
          fields: { ...target.fields },
        },
        editingOriginalKey: target.matchKey,
        undoStack: [],
      };
    }

    case "DELETE_HISTORY_MATCH": {
      const nextHistory = state.history.filter((m) => m.matchKey !== action.matchKey);
      const nextSelected =
        state.selectedQrKey === action.matchKey
          ? nextHistory[0]?.matchKey ?? null
          : state.selectedQrKey;
      return {
        ...state,
        history: nextHistory,
        selectedQrKey: nextSelected,
        screen: nextHistory.length === 0 && state.screen === "qr" ? "prematch" : state.screen,
      };
    }

    case "MARK_HISTORY_SYNCED": {
      if (action.matchKeys.length === 0) return state;
      const keySet = new Set(action.matchKeys);
      let changed = false;
      const nextHistory = state.history.map((m) => {
        if (!keySet.has(m.matchKey)) return m;
        if (Boolean(m.synced) === action.synced) return m;
        changed = true;
        return { ...m, synced: action.synced };
      });
      return changed ? { ...state, history: nextHistory } : state;
    }

    case "OPEN_HISTORY_SCREEN": {
      if (state.history.length === 0) return state;
      return {
        ...state,
        screen: "qr",
        selectedQrKey: state.selectedQrKey ?? state.history[0]?.matchKey ?? null,
      };
    }

    case "START_NEXT_MATCH": {
      return {
        ...state,
        screen: "prematch",
      };
    }
  }
}

/** Reducer wrapper that writes scouter state to localStorage synchronously on every action. */
export function persistingScouterReducer(
  state: ScouterState,
  action: ScouterAction,
): ScouterState {
  const next = scouterReducer(state, action);
  if (next !== state) {
    if (action.type === "SWITCH_SCHEMA") {
      // Newly loaded schema state is already persisted; no extra write needed unless modified.
      return next;
    }
    persistScouterState(next);
  }
  return next;
}
