import { describe, expect, it } from "vitest";
import { TEST_GAME_CONFIG } from "./fixtures/testGameConfig";
import {
  areRecordsDataEqual,
  diffMatchRecords,
  parseWireToMatch,
  sanitizeLiveInput,
  sanitizeWireText,
  serializeMatchToWire,
} from "../protocol/qrWire";
import type { MatchRecord } from "../types/match";

function makeSampleRecord(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    schemaVersion: "v1",
    matchKey: "2027va_qm14_122",
    scouterName: "Alex",
    matchNumber: 14,
    teamNumber: 122,
    alliance: "R",
    fields: {
      autoClimb: true,
      autoFuelInHub: 2,
      teleopFuelInHub: 4,
      endgameLevel: "Level2",
    },
    notes: "Fast cycle time, weak defense",
    updatedAt: 1700000000000,
    ...overrides,
  };
}

describe("qrWire protocol", () => {
  it("serializes and parses a MatchRecord round-trip faithfully", () => {
    const record = makeSampleRecord();
    const wire = serializeMatchToWire(record, TEST_GAME_CONFIG);

    expect(wire).toBe(
      "v1|2027va_qm14_122|Alex|14|122|R|1|2|4|Level2|Fast cycle time, weak defense",
    );

    const parsed = parseWireToMatch(wire, TEST_GAME_CONFIG);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.record.schemaVersion).toBe("v1");
    expect(parsed.record.matchKey).toBe("2027va_qm14_122");
    expect(parsed.record.scouterName).toBe("Alex");
    expect(parsed.record.matchNumber).toBe(14);
    expect(parsed.record.teamNumber).toBe(122);
    expect(parsed.record.alliance).toBe("R");
    expect(parsed.record.fields).toEqual({
      autoClimb: true,
      autoFuelInHub: 2,
      teleopFuelInHub: 4,
      endgameLevel: "Level2",
    });
    expect(parsed.record.notes).toBe("Fast cycle time, weak defense");
  });

  it("strips pipe characters and newlines from notes and scouterName", () => {
    expect(sanitizeLiveInput("fast|bot\nline2")).toBe("fast bot line2");
    expect(sanitizeWireText("  fast|bot\r\nline2  ")).toBe("fast bot line2");

    const record = makeSampleRecord({
      scouterName: "A|B",
      notes: "Great intake | fast\nclimb",
    });
    const wire = serializeMatchToWire(record, TEST_GAME_CONFIG);
    expect(wire.split("|")).toHaveLength(11);

    const parsed = parseWireToMatch(wire, TEST_GAME_CONFIG);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.record.scouterName).toBe("A B");
      expect(parsed.record.notes).toBe("Great intake   fast climb");
    }
  });

  it("rejects mismatched schemaVersion, wrong segment count, and invalid values", () => {
    expect(parseWireToMatch("", TEST_GAME_CONFIG)).toEqual({
      ok: false,
      error: "Empty QR payload.",
    });

    const wrongVersion = parseWireToMatch(
      "v2|2027va_qm14_122|Alex|14|122|R|1|2|4|Level2|notes",
      TEST_GAME_CONFIG,
    );
    expect(wrongVersion.ok).toBe(false);

    const badSegmentCount = parseWireToMatch(
      "v1|2027va_qm14_122|Alex|14",
      TEST_GAME_CONFIG,
    );
    expect(badSegmentCount.ok).toBe(false);

    const badAlliance = parseWireToMatch(
      "v1|2027va_qm14_122|Alex|14|122|G|1|2|4|Level2|notes",
      TEST_GAME_CONFIG,
    );
    expect(badAlliance.ok).toBe(false);

    const badSelect = parseWireToMatch(
      "v1|2027va_qm14_122|Alex|14|122|R|1|2|4|Level99|notes",
      TEST_GAME_CONFIG,
    );
    expect(badSelect.ok).toBe(false);
  });

  it("compares data equality ignoring updatedAt and produces accurate field diffs", () => {
    const a = makeSampleRecord({ updatedAt: 100 });
    const b = makeSampleRecord({ updatedAt: 999999 });
    expect(areRecordsDataEqual(a, b, TEST_GAME_CONFIG)).toBe(true);

    const modified = makeSampleRecord({
      fields: {
        autoClimb: false,
        autoFuelInHub: 2,
        teleopFuelInHub: 6,
        endgameLevel: "Level3",
      },
      notes: "Updated note",
    });

    expect(areRecordsDataEqual(a, modified, TEST_GAME_CONFIG)).toBe(false);
    const diffs = diffMatchRecords(a, modified, TEST_GAME_CONFIG);
    expect(diffs.map((d) => d.fieldId)).toEqual([
      "autoClimb",
      "teleopFuelInHub",
      "endgameLevel",
      "notes",
    ]);
  });

  it("encodes and parses non-default schemas with <schemaId>:<schemaVersion> wire headers", async () => {
    const { SCHEMA_2025_REEFSCAPE } = await import("../config/schemaRegistry");
    const rec: MatchRecord = {
      schemaVersion: "2025-reefscape:v1",
      matchKey: "2025va_qm5_118",
      scouterName: "Mia",
      matchNumber: 5,
      teamNumber: 118,
      alliance: "B",
      fields: {
        autoLeave: true,
        autoCoralL4: 2,
        teleopCoralL4: 4,
        endgameBarge: "Deep",
      },
      notes: "Strong reef cycle",
      updatedAt: 1700000000000,
    };

    const wire = serializeMatchToWire(rec, SCHEMA_2025_REEFSCAPE);
    expect(wire.startsWith("2025-reefscape:v1|2025va_qm5_118|Mia|5|118|B|")).toBe(true);

    const parsed = parseWireToMatch(wire, SCHEMA_2025_REEFSCAPE);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.record.fields.autoLeave).toBe(true);
      expect(parsed.record.fields.endgameBarge).toBe("Deep");
    }

    const crossReject = parseWireToMatch(wire, TEST_GAME_CONFIG);
    expect(crossReject.ok).toBe(false);
  });
});
