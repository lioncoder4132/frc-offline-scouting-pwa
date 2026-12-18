import { describe, expect, it } from "vitest";
import {
  CONFIG_QR_PREFIX,
  SCHEMA_2024_CRESCENDO,
  SCHEMA_2025_REEFSCAPE,
  decodeSchemaFromQr,
  encodeSchemaToQr,
  exportSchemaToJson,
  findSchemaByWireHeader,
  getAllSchemas,
  importSchemaFromJson,
  validateAndNormalizeSchema,
} from "../config/schemaRegistry";
import {
  loadMasterRecords,
  loadPointWeights,
  loadScouterHistory,
  saveMasterRecords,
  savePointWeights,
  saveScouterHistory,
} from "../storage/localStore";
import { TEST_GAME_CONFIG } from "./fixtures/testGameConfig";

describe("schemaRegistry and multi-schema isolation", () => {
  it("provides 4 built-in FRC presets and validates custom schemas", () => {
    const all = getAllSchemas([]);
    expect(all.length).toBe(4);
    expect(all.some((s) => s.id === "2025-reefscape")).toBe(true);
    expect(all.some((s) => s.id === "2024-crescendo")).toBe(true);

    const valid = validateAndNormalizeSchema({
      name: "2028 Offseason|Test",
      year: 2028,
      schemaVersion: "v1",
      defaultEventCode: "2028off",
      defaultMatchType: "qm",
      fields: [
        {
          id: "autoScore",
          phase: "auto",
          label: "Auto|Pieces",
          type: "counter",
          defaultValue: 0,
          min: 0,
          pointsPerUnit: 5,
        },
      ],
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.schema.name).toBe("2028 Offseason Test");
      expect(valid.schema.fields[0]?.label).toBe("Auto Pieces");
      expect(valid.schema.isBuiltIn).toBe(false);
    }

    const duplicateIds = validateAndNormalizeSchema({
      name: "Bad Schema",
      fields: [
        { id: "dup", phase: "auto", label: "A", type: "boolean", defaultValue: false },
        { id: "dup", phase: "teleop", label: "B", type: "boolean", defaultValue: false },
      ],
    });
    expect(duplicateIds.ok).toBe(false);
  });

  it("round-trips schemas through Config QR strings and JSON export/import", () => {
    const qrPayload = encodeSchemaToQr(SCHEMA_2025_REEFSCAPE);
    expect(qrPayload.startsWith(CONFIG_QR_PREFIX)).toBe(true);

    const decoded = decodeSchemaFromQr(qrPayload);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.schema.id).toBe("2025-reefscape");
      expect(decoded.schema.fields.length).toBe(SCHEMA_2025_REEFSCAPE.fields.length);
    }

    const json = exportSchemaToJson(SCHEMA_2024_CRESCENDO);
    const fromJson = importSchemaFromJson(json);
    expect(fromJson.ok).toBe(true);
    if (fromJson.ok) {
      expect(fromJson.schema.id).toBe("2024-crescendo");
    }

    expect(findSchemaByWireHeader("2025-reefscape:v1", getAllSchemas([]))?.id).toBe(
      "2025-reefscape",
    );
    expect(findSchemaByWireHeader("v1", getAllSchemas([]))?.id).toBe("2026-rebuilt");
  });

  it("isolates scouter history, master records, and point weights per schema", () => {
    saveMasterRecords(
      [
        {
          schemaVersion: "v1",
          matchKey: "2027va_qm1_122",
          scouterName: "Alex",
          matchNumber: 1,
          teamNumber: 122,
          alliance: "R",
          fields: { autoClimb: true },
          notes: "",
          updatedAt: 1000,
        },
      ],
      TEST_GAME_CONFIG,
    );

    saveMasterRecords(
      [
        {
          schemaVersion: "2025-reefscape:v1",
          matchKey: "2025va_qm1_254",
          scouterName: "Sam",
          matchNumber: 1,
          teamNumber: 254,
          alliance: "B",
          fields: { autoLeave: true },
          notes: "",
          updatedAt: 2000,
        },
      ],
      SCHEMA_2025_REEFSCAPE,
    );

    saveScouterHistory(
      [
        {
          schemaVersion: "2025-reefscape:v1",
          matchKey: "2025va_qm2_118",
          scouterName: "Sam",
          matchNumber: 2,
          teamNumber: 118,
          alliance: "R",
          fields: {},
          notes: "",
          updatedAt: 3000,
        },
      ],
      SCHEMA_2025_REEFSCAPE,
    );

    savePointWeights({ autoLeave: 99 }, SCHEMA_2025_REEFSCAPE);

    expect(loadMasterRecords(TEST_GAME_CONFIG)).toHaveLength(1);
    expect(loadMasterRecords(TEST_GAME_CONFIG)[0]?.teamNumber).toBe(122);
    expect(loadMasterRecords(SCHEMA_2025_REEFSCAPE)).toHaveLength(1);
    expect(loadMasterRecords(SCHEMA_2025_REEFSCAPE)[0]?.teamNumber).toBe(254);

    expect(loadScouterHistory(TEST_GAME_CONFIG)).toHaveLength(0);
    expect(loadScouterHistory(SCHEMA_2025_REEFSCAPE)).toHaveLength(1);
    expect(loadPointWeights(SCHEMA_2025_REEFSCAPE).autoLeave).toBe(99);
    expect(loadPointWeights(TEST_GAME_CONFIG).autoClimb).toBe(6);
  });
});
