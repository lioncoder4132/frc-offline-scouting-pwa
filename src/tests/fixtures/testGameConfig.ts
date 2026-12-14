import type { GameConfig } from "../../types/match";

/**
 * Fixed GameConfig fixture for unit and integration tests so edits to the live
 * `src/config/gameConfig.ts` (weights, fields, or schemaVersion) do not break tests.
 */
export const TEST_GAME_CONFIG: GameConfig = {
  schemaVersion: "v1",
  branding: {
    title: "FRC TELEMETRY",
    teamLabel: "",
  },
  defaultEventCode: "2027va",
  defaultMatchType: "qm",
  fields: [
    {
      id: "autoClimb",
      phase: "auto",
      label: "Auto Climb",
      type: "boolean",
      defaultValue: false,
      pointsWhenTrue: 6,
    },
    {
      id: "autoFuelInHub",
      phase: "auto",
      label: "Fuel in Hub",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 4,
    },
    {
      id: "teleopFuelInHub",
      phase: "teleop",
      label: "Fuel in Hub",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 2,
    },
    {
      id: "endgameLevel",
      phase: "endgame",
      label: "Endgame Climb",
      type: "select",
      defaultValue: "None",
      options: ["None", "Level1", "Level2", "Level3"],
      optionPoints: {
        None: 0,
        Level1: 2,
        Level2: 6,
        Level3: 12,
      },
    },
  ],
};
