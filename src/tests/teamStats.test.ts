import { describe, expect, it } from "vitest";
import {
  computeAllianceProjection,
  computeMatchScore,
  computeTeamStats,
} from "../analytics/teamStats";
import { createDefaultPointWeights } from "../config/gameConfig";
import { TEST_GAME_CONFIG } from "./fixtures/testGameConfig";
import type { MatchRecord } from "../types/match";

function makeRecord(
  matchNumber: number,
  teamNumber: number,
  autoClimb: boolean,
  autoFuel: number,
  teleopFuel: number,
  endgame: string,
  notes = "",
): MatchRecord {
  return {
    schemaVersion: "v1",
    matchKey: `2027va_qm${matchNumber}_${teamNumber}`,
    scouterName: "Alex",
    matchNumber,
    teamNumber,
    alliance: "R",
    fields: {
      autoClimb,
      autoFuelInHub: autoFuel,
      teleopFuelInHub: teleopFuel,
      endgameLevel: endgame,
    },
    notes,
    updatedAt: 1700000000000 + matchNumber,
  };
}

describe("teamStats offline analytics engine", () => {
  it("computes phase and total match scores using default and custom point weights", () => {
    const weights = createDefaultPointWeights(TEST_GAME_CONFIG);
    const rec = makeRecord(1, 122, true, 2, 5, "Level2");

    // Default weights: autoClimb(6) + 2*4(8) = 14 auto; 5*2 = 10 teleop; Level2 = 6 endgame => 30 total
    expect(computeMatchScore(rec, weights, TEST_GAME_CONFIG)).toEqual({
      auto: 14,
      teleop: 10,
      endgame: 6,
      total: 30,
    });

    const customWeights = {
      ...weights,
      teleopFuelInHub: 3,
      endgameLevel: { None: 0, Level1: 1, Level2: 10, Level3: 15 },
    };
    expect(computeMatchScore(rec, customWeights, TEST_GAME_CONFIG)).toEqual({
      auto: 14,
      teleop: 15,
      endgame: 10,
      total: 39,
    });
  });

  it("aggregates team averages, max/min, boolean %, and chronological match points", () => {
    const weights = createDefaultPointWeights(TEST_GAME_CONFIG);
    const records = [
      makeRecord(8, 122, true, 2, 4, "Level2", "Solid match 8"),
      makeRecord(2, 122, false, 1, 2, "Level1", "Slow start"),
      makeRecord(4, 254, true, 3, 6, "Level3", "Fast cycle"),
    ];

    const summaries = computeTeamStats(records, weights, TEST_GAME_CONFIG);
    expect(summaries).toHaveLength(2);
    // Team 254: 6 + 12 = 18 auto, 12 teleop, 12 endgame => 42
    expect(summaries[0]?.teamNumber).toBe(254);
    expect(summaries[0]?.avgTotal).toBe(42);

    const team122 = summaries[1]!;
    expect(team122.teamNumber).toBe(122);
    expect(team122.matchesPlayed).toBe(2);
    // Match 2: auto 4, teleop 4, endgame 2 = 10; Match 8: auto 14, teleop 8, endgame 6 = 28 -> avg 19
    expect(team122.avgTotal).toBe(19);
    expect(team122.minTotal).toBe(10);
    expect(team122.maxTotal).toBe(28);
    expect(team122.matches.map((m) => m.matchNumber)).toEqual([2, 8]);
    expect(team122.fieldStats.autoClimb).toEqual({
      type: "boolean",
      rate: 50,
      trueCount: 1,
    });
    expect(team122.fieldStats.autoFuelInHub).toEqual({
      type: "counter",
      avg: 1.5,
      max: 2,
      min: 1,
      total: 3,
    });
  });

  it("computes 3-team alliance projection while deduplicating repeated team slots", () => {
    const weights = createDefaultPointWeights(TEST_GAME_CONFIG);
    const summaries = computeTeamStats(
      [
        makeRecord(1, 122, true, 2, 4, "Level2"), // 14 / 8 / 6 => 28
        makeRecord(1, 254, true, 3, 6, "Level3"), // 18 / 12 / 12 => 42
        makeRecord(1, 1678, false, 1, 5, "Level1"), // 4 / 10 / 2 => 16
      ],
      weights,
      TEST_GAME_CONFIG,
    );

    const projection = computeAllianceProjection([122, 254, 1678], summaries);
    expect(projection.teams).toHaveLength(3);
    expect(projection.auto).toBe(36);
    expect(projection.teleop).toBe(30);
    expect(projection.endgame).toBe(20);
    expect(projection.total).toBe(86);

    const deduped = computeAllianceProjection([122, 122, null], summaries);
    expect(deduped.teams).toHaveLength(1);
    expect(deduped.total).toBe(28);
  });
});
