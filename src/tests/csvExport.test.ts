import { describe, expect, it } from "vitest";
import { TEST_GAME_CONFIG } from "./fixtures/testGameConfig";
import { buildCsvString, escapeCsvCell } from "../export/csvExport";
import type { MatchRecord } from "../types/match";

describe("csvExport", () => {
  it("escapes RFC 4180 special characters properly", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell('fast, "strong" bot')).toBe('"fast, ""strong"" bot"');
  });

  it("builds CSV headers from GameConfig and escapes notes", () => {
    const records: MatchRecord[] = [
      {
        schemaVersion: "v1",
        matchKey: "2027va_qm14_122",
        scouterName: "Alex",
        matchNumber: 14,
        teamNumber: 122,
        alliance: "R",
        fields: {
          autoClimb: true,
          autoFuelInHub: 2,
          teleopFuelInHub: 5,
          endgameLevel: "Level2",
        },
        notes: 'Fast cycle, "solid" defense',
        updatedAt: Date.UTC(2027, 2, 14, 15, 30, 0),
      },
    ];

    const csv = buildCsvString(records, TEST_GAME_CONFIG);
    const lines = csv.split("\r\n");

    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      "MatchKey,SchemaVersion,MatchNumber,TeamNumber,Alliance,Scouter,AUTO - Auto Climb,AUTO - Fuel in Hub,TELEOP - Fuel in Hub,ENDGAME - Endgame Climb,Notes,UpdatedAtISO",
    );
    expect(lines[1]).toBe(
      '2027va_qm14_122,v1,14,122,Red,Alex,1,2,5,Level2,"Fast cycle, ""solid"" defense",2027-03-14T15:30:00.000Z',
    );
  });
});
