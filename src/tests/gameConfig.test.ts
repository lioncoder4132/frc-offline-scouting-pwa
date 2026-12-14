import { describe, expect, it } from "vitest";
import { computeMatchScore } from "../analytics/teamStats";
import {
  GAME_CONFIG,
  buildMatchKey,
  createDefaultFields,
  createDefaultPointWeights,
} from "../config/gameConfig";
import { buildCsvString } from "../export/csvExport";
import { parseWireToMatch, serializeMatchToWire } from "../protocol/qrWire";
import type { MatchRecord } from "../types/match";

describe("GAME_CONFIG schema & integration sanity checks", () => {
  it("has valid top-level metadata", () => {
    expect(GAME_CONFIG.schemaVersion.trim().length).toBeGreaterThan(0);
    expect(GAME_CONFIG.schemaVersion).not.toMatch(/[|\r\n]/);
    expect(GAME_CONFIG.branding.title.trim().length).toBeGreaterThan(0);
    expect(GAME_CONFIG.defaultEventCode.trim().length).toBeGreaterThan(0);
    expect(["qm", "p", "sf"]).toContain(GAME_CONFIG.defaultMatchType);
    expect(GAME_CONFIG.fields.length).toBeGreaterThan(0);
  });

  it("defines valid, unique fields with consistent defaults and point weights", () => {
    const seenIds = new Set<string>();

    for (const field of GAME_CONFIG.fields) {
      expect(field.id.trim().length).toBeGreaterThan(0);
      expect(seenIds.has(field.id)).toBe(false);
      seenIds.add(field.id);

      expect(field.label.trim().length).toBeGreaterThan(0);
      expect(["auto", "teleop", "endgame"]).toContain(field.phase);

      if (field.type === "boolean") {
        expect(typeof field.defaultValue).toBe("boolean");
        if (field.pointsWhenTrue !== undefined) {
          expect(Number.isFinite(field.pointsWhenTrue)).toBe(true);
        }
      } else if (field.type === "counter") {
        expect(typeof field.defaultValue).toBe("number");
        const defaultNum = field.defaultValue as number;
        expect(Number.isFinite(defaultNum)).toBe(true);
        if (field.min !== undefined) {
          expect(defaultNum).toBeGreaterThanOrEqual(field.min);
        }
        if (field.max !== undefined) {
          expect(defaultNum).toBeLessThanOrEqual(field.max);
          if (field.min !== undefined) {
            expect(field.min).toBeLessThanOrEqual(field.max);
          }
        }
        if (field.pointsPerUnit !== undefined) {
          expect(Number.isFinite(field.pointsPerUnit)).toBe(true);
        }
      } else {
        expect(Array.isArray(field.options)).toBe(true);
        const options = field.options ?? [];
        expect(options.length).toBeGreaterThan(0);

        const seenOptions = new Set<string>();
        for (const opt of options) {
          expect(opt.trim().length).toBeGreaterThan(0);
          expect(opt).not.toMatch(/[|\r\n]/);
          expect(seenOptions.has(opt)).toBe(false);
          seenOptions.add(opt);
        }

        expect(typeof field.defaultValue).toBe("string");
        expect(options).toContain(field.defaultValue);

        if (field.optionPoints !== undefined) {
          for (const [optKey, pts] of Object.entries(field.optionPoints)) {
            expect(options).toContain(optKey);
            expect(Number.isFinite(pts)).toBe(true);
          }
        }
      }
    }
  });

  it("works end-to-end across weights, QR wire round-trip, scoring, and CSV export", () => {
    const weights = createDefaultPointWeights(GAME_CONFIG);
    for (const field of GAME_CONFIG.fields) {
      const weight = weights[field.id];
      if (field.type === "select") {
        expect(typeof weight).toBe("object");
        expect(weight).not.toBeNull();
        const optionMap = weight as Record<string, number>;
        for (const opt of field.options ?? []) {
          expect(typeof optionMap[opt]).toBe("number");
          expect(Number.isFinite(optionMap[opt])).toBe(true);
        }
      } else {
        expect(typeof weight).toBe("number");
        expect(Number.isFinite(weight)).toBe(true);
      }
    }

    const record: MatchRecord = {
      schemaVersion: GAME_CONFIG.schemaVersion,
      matchKey: buildMatchKey(
        GAME_CONFIG.defaultEventCode,
        GAME_CONFIG.defaultMatchType,
        1,
        122,
      ),
      scouterName: "Alex",
      matchNumber: 1,
      teamNumber: 122,
      alliance: "R",
      fields: createDefaultFields(GAME_CONFIG),
      notes: "Smoke test",
      updatedAt: 1700000000000,
    };

    const wire = serializeMatchToWire(record, GAME_CONFIG);
    const parsed = parseWireToMatch(wire, GAME_CONFIG);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.record.fields).toEqual(record.fields);
    }

    const score = computeMatchScore(record, weights, GAME_CONFIG);
    expect(Number.isFinite(score.auto)).toBe(true);
    expect(Number.isFinite(score.teleop)).toBe(true);
    expect(Number.isFinite(score.endgame)).toBe(true);
    expect(Number.isFinite(score.total)).toBe(true);

    const csv = buildCsvString([record], GAME_CONFIG);
    expect(csv.split("\r\n")).toHaveLength(2);
  });
});
