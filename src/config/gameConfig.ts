import type {
  FieldPhase,
  FieldValue,
  GameConfig,
  GameFieldConfig,
  MatchType,
  PointWeights,
} from "../types/match";

/**
 * SINGLE SOURCE OF TRUTH for branding, season game schema, and default point weights.
 *
 * At January Kickoff:
 * 1. Bump `schemaVersion` (e.g. "v2").
 * 2. Update `fields` with the new Auto, Teleop, and Endgame tasks + optional point weights.
 * 3. Optionally set `branding.teamLabel` (e.g. "TEAM 122").
 * Active Match UI, QR wire format, conflict diffs, CSV headers, and Live Charts update automatically.
 */
export const GAME_CONFIG: GameConfig = {
  id: "2026-rebuilt",
  name: "2026 REBUILT",
  year: 2026,
  description: "Default 2026 REBUILT schema (legacy v1 QR compatible)",
  isBuiltIn: true,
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
      pointsWhenTrue: 15,
    },
    {
      id: "autoFuelInHub",
      phase: "auto",
      label: "Fuel in Hub",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 1,
    },
    {
      id: "teleopFuelInHub",
      phase: "teleop",
      label: "Fuel in Hub",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 1,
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
        Level1: 10,
        Level2: 20,
        Level3: 30,
      },
    },
  ],
};

/** Build default PointWeights keyed by field id from GAME_CONFIG. */
export function createDefaultPointWeights(
  config: GameConfig = GAME_CONFIG,
): PointWeights {
  const weights: PointWeights = {};
  for (const field of config.fields) {
    if (field.type === "counter") {
      weights[field.id] = field.pointsPerUnit ?? 0;
    } else if (field.type === "boolean") {
      weights[field.id] = field.pointsWhenTrue ?? 0;
    } else {
      const optionMap: Record<string, number> = {};
      for (const opt of field.options ?? []) {
        optionMap[opt] = field.optionPoints?.[opt] ?? 0;
      }
      weights[field.id] = optionMap;
    }
  }
  return weights;
}

/** Create a fresh map of field values initialized to each field's defaultValue. */
export function createDefaultFields(
  config: GameConfig = GAME_CONFIG,
): Record<string, FieldValue> {
  const fields: Record<string, FieldValue> = {};
  for (const field of config.fields) {
    fields[field.id] = field.defaultValue;
  }
  return fields;
}

/** Build a deterministic deduplication key such as "2027va_qm14_122". */
export function buildMatchKey(
  eventCode: string,
  matchType: MatchType,
  matchNumber: number,
  teamNumber: number,
): string {
  const cleanEvent = eventCode.trim().toLowerCase().replace(/[^a-z0-9]/g, "") || "event";
  const mNum = Math.max(1, Math.trunc(matchNumber));
  const tNum = Math.max(1, Math.trunc(teamNumber));
  return `${cleanEvent}_${matchType}${mNum}_${tNum}`;
}

/** Return the ordered list of fields belonging to a given match phase tab. */
export function getFieldsByPhase(
  phase: FieldPhase,
  config: GameConfig = GAME_CONFIG,
): readonly GameFieldConfig[] {
  return config.fields.filter((field) => field.phase === phase);
}

/** Return the normalized schema id for storage scoping and display. */
export function getSchemaId(config: GameConfig = GAME_CONFIG): string {
  return config.id?.trim() || "default";
}

/**
 * Return the wire header string encoded as segment 0 in match QR payloads.
 * The default 2026-rebuilt schema emits its bare schemaVersion ("v1") for legacy QR compatibility.
 */
export function getWireSchemaHeader(config: GameConfig = GAME_CONFIG): string {
  const id = config.id?.trim();
  if (!id || id === "2026-rebuilt" || id === "default") {
    return config.schemaVersion;
  }
  return `${id}:${config.schemaVersion}`;
}
