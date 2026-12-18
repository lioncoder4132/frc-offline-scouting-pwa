import { describe, expect, it, vi } from "vitest";

vi.mock("../config/gameConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../config/gameConfig")>();
  const { TEST_GAME_CONFIG } = await import("./fixtures/testGameConfig");
  return {
    ...actual,
    GAME_CONFIG: TEST_GAME_CONFIG,
    createDefaultPointWeights: (config = TEST_GAME_CONFIG) =>
      actual.createDefaultPointWeights(config),
    createDefaultFields: (config = TEST_GAME_CONFIG) =>
      actual.createDefaultFields(config),
    getFieldsByPhase: (
      phase: Parameters<typeof actual.getFieldsByPhase>[0],
      config = TEST_GAME_CONFIG,
    ) => actual.getFieldsByPhase(phase, config),
  };
});

import { MAX_NOTES_LENGTH } from "../protocol/qrWire";
import {
  createInitialScouterState,
  persistingScouterReducer,
} from "../state/scouterReducer";

describe("scouterReducer & immediate localStorage persistence", () => {
  it("persists every tap immediately and survives simulated page reload", () => {
    let state = createInitialScouterState();
    state = persistingScouterReducer(state, {
      type: "START_MATCH",
      payload: {
        scouterName: "Alex",
        matchNumber: 14,
        teamNumber: 122,
        alliance: "R",
        eventCode: "2027va",
        matchType: "qm",
      },
    });
    state = persistingScouterReducer(state, {
      type: "ADJUST_COUNTER",
      fieldId: "autoFuelInHub",
      delta: 1,
    });
    state = persistingScouterReducer(state, {
      type: "TOGGLE_BOOLEAN",
      fieldId: "autoClimb",
    });

    // Simulate closing and reopening the browser tab
    const rehydrated = createInitialScouterState();
    expect(rehydrated.screen).toBe("active");
    expect(rehydrated.activeDraft?.matchKey).toBe("2027va_qm14_122");
    expect(rehydrated.activeDraft?.fields.autoFuelInHub).toBe(1);
    expect(rehydrated.activeDraft?.fields.autoClimb).toBe(true);
    expect(rehydrated.prefs.scouterName).toBe("Alex");
  });

  it("supports multi-step LIFO Undo across counters, booleans, selects, and notes", () => {
    let state = createInitialScouterState();
    state = persistingScouterReducer(state, {
      type: "START_MATCH",
      payload: {
        scouterName: "Sam",
        matchNumber: 3,
        teamNumber: 254,
        alliance: "B",
        eventCode: "2027va",
        matchType: "qm",
      },
    });

    state = persistingScouterReducer(state, {
      type: "ADJUST_COUNTER",
      fieldId: "teleopFuelInHub",
      delta: 1,
    });
    state = persistingScouterReducer(state, {
      type: "ADJUST_COUNTER",
      fieldId: "teleopFuelInHub",
      delta: 1,
    });
    state = persistingScouterReducer(state, {
      type: "SET_FIELD_VALUE",
      fieldId: "endgameLevel",
      value: "Level3",
    });
    state = persistingScouterReducer(state, {
      type: "SET_NOTES",
      notes: "Great",
    });
    state = persistingScouterReducer(state, {
      type: "SET_NOTES",
      notes: "Great cycle",
    });

    // Notes coalesced into 1 undo step, so 4 steps total
    expect(state.undoStack).toHaveLength(4);

    state = persistingScouterReducer(state, { type: "UNDO" });
    expect(state.activeDraft?.notes).toBe("");
    expect(state.activeDraft?.fields.endgameLevel).toBe("Level3");

    state = persistingScouterReducer(state, { type: "UNDO" });
    expect(state.activeDraft?.fields.endgameLevel).toBe("None");

    state = persistingScouterReducer(state, { type: "UNDO" });
    expect(state.activeDraft?.fields.teleopFuelInHub).toBe(1);

    state = persistingScouterReducer(state, { type: "UNDO" });
    expect(state.activeDraft?.fields.teleopFuelInHub).toBe(0);
  });

  it("auto-increments Match # on finish and edits history without duplicating matchKey", () => {
    let state = createInitialScouterState();
    state = persistingScouterReducer(state, {
      type: "START_MATCH",
      payload: {
        scouterName: "Alex",
        matchNumber: 5,
        teamNumber: 122,
        alliance: "R",
        eventCode: "2027va",
        matchType: "qm",
      },
    });
    state = persistingScouterReducer(state, {
      type: "ADJUST_COUNTER",
      fieldId: "autoFuelInHub",
      delta: 1,
    });
    state = persistingScouterReducer(state, { type: "FINISH_MATCH" });

    expect(state.screen).toBe("qr");
    expect(state.prefs.nextMatchNumber).toBe(6);
    expect(state.history).toHaveLength(1);
    expect(state.selectedQrKey).toBe("2027va_qm5_122");

    // Reopen match 5 to edit it
    state = persistingScouterReducer(state, {
      type: "EDIT_HISTORY_MATCH",
      matchKey: "2027va_qm5_122",
    });
    expect(state.screen).toBe("active");
    state = persistingScouterReducer(state, {
      type: "ADJUST_COUNTER",
      fieldId: "autoFuelInHub",
      delta: 1,
    });
    state = persistingScouterReducer(state, { type: "FINISH_MATCH" });

    expect(state.history).toHaveLength(1);
    expect(state.history[0]?.fields.autoFuelInHub).toBe(2);
    // Editing an older match should not increment nextMatchNumber again
    expect(state.prefs.nextMatchNumber).toBe(6);
  });

  it("clamps match notes to MAX_NOTES_LENGTH (150 chars) on edit and finish", () => {
    let state = createInitialScouterState();
    state = persistingScouterReducer(state, {
      type: "START_MATCH",
      payload: {
        scouterName: "Alex M.",
        matchNumber: 8,
        teamNumber: 122,
        alliance: "R",
        eventCode: "2027va",
        matchType: "qm",
      },
    });

    const longNotes = "a".repeat(220);
    state = persistingScouterReducer(state, {
      type: "SET_NOTES",
      notes: longNotes,
    });

    expect(state.activeDraft?.notes).toHaveLength(MAX_NOTES_LENGTH);

    state = persistingScouterReducer(state, { type: "FINISH_MATCH" });
    expect(state.history[0]?.notes).toHaveLength(MAX_NOTES_LENGTH);
  });
});
