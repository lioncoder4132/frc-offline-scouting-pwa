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

import { createInitialMasterState, persistingMasterReducer } from "../state/masterStore";

const WIRE_1 = "v1|2027va_qm14_122|Alex|14|122|R|1|2|4|Level2|Fast cycle";
const WIRE_1_DIFF = "v1|2027va_qm14_122|Alex|14|122|R|1|3|4|Level3|Updated climb";

describe("masterStore smart deduplication", () => {
  it("saves new scans and ignores identical duplicates", () => {
    let state = createInitialMasterState();
    state = persistingMasterReducer(state, { type: "INGEST_WIRE", raw: WIRE_1 });

    expect(state.records).toHaveLength(1);
    expect(state.statusBanner.kind).toBe("saved");
    expect(state.pendingConflict).toBeNull();

    state = persistingMasterReducer(state, { type: "INGEST_WIRE", raw: WIRE_1 });
    expect(state.records).toHaveLength(1);
    expect(state.statusBanner.kind).toBe("duplicate");
    expect(state.pendingConflict).toBeNull();
  });

  it("detects conflicts on differing values and supports overwrite vs keep", () => {
    let state = createInitialMasterState();
    state = persistingMasterReducer(state, { type: "INGEST_WIRE", raw: WIRE_1 });
    state = persistingMasterReducer(state, { type: "INGEST_WIRE", raw: WIRE_1_DIFF });

    expect(state.pendingConflict).not.toBeNull();
    expect(state.statusBanner.kind).toBe("conflict");
    expect(state.pendingConflict?.diffs.map((d) => d.fieldId)).toEqual([
      "autoFuelInHub",
      "endgameLevel",
      "notes",
    ]);

    // Keep existing
    const kept = persistingMasterReducer(state, {
      type: "RESOLVE_CONFLICT",
      choice: "keep",
    });
    expect(kept.pendingConflict).toBeNull();
    expect(kept.records[0]?.fields.autoFuelInHub).toBe(2);

    // Trigger again and overwrite
    state = persistingMasterReducer(kept, { type: "INGEST_WIRE", raw: WIRE_1_DIFF });
    const overwritten = persistingMasterReducer(state, {
      type: "RESOLVE_CONFLICT",
      choice: "overwrite",
    });
    expect(overwritten.pendingConflict).toBeNull();
    expect(overwritten.records[0]?.fields.autoFuelInHub).toBe(3);
    expect(overwritten.records[0]?.fields.endgameLevel).toBe("Level3");
    expect(overwritten.statusBanner.kind).toBe("saved");

    // Verify persistence in localStorage
    const rehydrated = createInitialMasterState();
    expect(rehydrated.records).toHaveLength(1);
    expect(rehydrated.records[0]?.fields.autoFuelInHub).toBe(3);
  });

  it("supports deleting a record, clearing all, and restoring JSON backup", () => {
    let state = createInitialMasterState();
    state = persistingMasterReducer(state, { type: "INGEST_WIRE", raw: WIRE_1 });
    const backup = JSON.stringify(state.records);

    state = persistingMasterReducer(state, {
      type: "DELETE_RECORD",
      matchKey: "2027va_qm14_122",
    });
    expect(state.records).toHaveLength(0);

    state = persistingMasterReducer(state, {
      type: "IMPORT_JSON_BACKUP",
      jsonText: backup,
    });
    expect(state.records).toHaveLength(1);
    expect(state.records[0]?.teamNumber).toBe(122);

    state = persistingMasterReducer(state, { type: "CLEAR_ALL_RECORDS" });
    expect(state.records).toHaveLength(0);
  });

  it("detects cross-schema QR mismatches and tracks deduplicated burst stats", async () => {
    const { SCHEMA_2025_REEFSCAPE, getAllSchemas } = await import("../config/schemaRegistry");
    const schemas = getAllSchemas([]);

    let state = createInitialMasterState();
    // Ingest valid match + duplicate twice -> recentScans keeps single deduplicated duplicate entry
    state = persistingMasterReducer(state, {
      type: "INGEST_WIRE",
      raw: WIRE_1,
      availableSchemas: schemas,
    });
    state = persistingMasterReducer(state, {
      type: "INGEST_WIRE",
      raw: WIRE_1,
      availableSchemas: schemas,
    });
    state = persistingMasterReducer(state, {
      type: "INGEST_WIRE",
      raw: WIRE_1,
      availableSchemas: schemas,
    });

    expect(state.burstStats.saved).toBe(1);
    expect(state.burstStats.duplicate).toBe(2);
    expect(state.recentScans).toHaveLength(2);

    // Scan a 2025 REEFSCAPE QR while on default schema
    const reefWire = "2025-reefscape:v1|2025va_qm1_254|Sam|1|254|B|1|0|0|0|2|0|0|0|3|0|0|Deep|Fast";
    state = persistingMasterReducer(state, {
      type: "INGEST_WIRE",
      raw: reefWire,
      availableSchemas: schemas,
    });

    expect(state.schemaMismatch).not.toBeNull();
    expect(state.schemaMismatch?.matchedSchema?.id).toBe(SCHEMA_2025_REEFSCAPE.id);
    expect(state.statusBanner.kind).toBe("error");
    expect(state.burstStats.error).toBe(1);
  });
});
