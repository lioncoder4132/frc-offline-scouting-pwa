import { GAME_CONFIG, getSchemaId, getWireSchemaHeader } from "./gameConfig";
import { readJson, writeJson } from "../storage/localStore";
import type { FieldPhase, FieldValue, GameConfig, GameFieldConfig, MatchType } from "../types/match";

export const DEFAULT_SCHEMA_ID = "2026-rebuilt";
export const CONFIG_QR_PREFIX = "CFG1|";

export const SCHEMA_STORAGE_KEYS = {
  customSchemas: "frc_scout_v1_custom_schemas",
  activeSchemaId: "frc_scout_v1_active_schema_id",
} as const;

export const SCHEMA_2025_REEFSCAPE: GameConfig = {
  id: "2025-reefscape",
  name: "2025 REEFSCAPE",
  year: 2025,
  description: "2025 REEFSCAPE Coral, Algae, and Barge endgame schema",
  isBuiltIn: true,
  schemaVersion: "v1",
  branding: {
    title: "FRC TELEMETRY",
    teamLabel: "",
  },
  defaultEventCode: "2025va",
  defaultMatchType: "qm",
  fields: [
    {
      id: "autoLeave",
      phase: "auto",
      label: "Auto Leave",
      type: "boolean",
      defaultValue: false,
      pointsWhenTrue: 3,
    },
    {
      id: "autoCoralL1",
      phase: "auto",
      label: "Coral L1",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 3,
    },
    {
      id: "autoCoralL2",
      phase: "auto",
      label: "Coral L2",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 4,
    },
    {
      id: "autoCoralL3",
      phase: "auto",
      label: "Coral L3",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 6,
    },
    {
      id: "autoCoralL4",
      phase: "auto",
      label: "Coral L4",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 7,
    },
    {
      id: "teleopCoralL1",
      phase: "teleop",
      label: "Coral L1",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 2,
    },
    {
      id: "teleopCoralL2",
      phase: "teleop",
      label: "Coral L2",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 3,
    },
    {
      id: "teleopCoralL3",
      phase: "teleop",
      label: "Coral L3",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 4,
    },
    {
      id: "teleopCoralL4",
      phase: "teleop",
      label: "Coral L4",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 5,
    },
    {
      id: "algaeProcessor",
      phase: "teleop",
      label: "Algae Processor",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 6,
    },
    {
      id: "algaeNet",
      phase: "teleop",
      label: "Algae Net",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 4,
    },
    {
      id: "endgameBarge",
      phase: "endgame",
      label: "Barge Endgame",
      type: "select",
      defaultValue: "None",
      options: ["None", "Park", "Shallow", "Deep"],
      optionPoints: {
        None: 0,
        Park: 2,
        Shallow: 6,
        Deep: 12,
      },
    },
  ],
};

export const SCHEMA_2024_CRESCENDO: GameConfig = {
  id: "2024-crescendo",
  name: "2024 CRESCENDO",
  year: 2024,
  description: "2024 CRESCENDO Amp, Speaker, Trap, and Stage climb schema",
  isBuiltIn: true,
  schemaVersion: "v1",
  branding: {
    title: "FRC TELEMETRY",
    teamLabel: "",
  },
  defaultEventCode: "2024va",
  defaultMatchType: "qm",
  fields: [
    {
      id: "autoLeave",
      phase: "auto",
      label: "Auto Leave",
      type: "boolean",
      defaultValue: false,
      pointsWhenTrue: 2,
    },
    {
      id: "autoAmp",
      phase: "auto",
      label: "Amp Notes",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 2,
    },
    {
      id: "autoSpeaker",
      phase: "auto",
      label: "Speaker Notes",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 5,
    },
    {
      id: "teleopAmp",
      phase: "teleop",
      label: "Amp Notes",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 1,
    },
    {
      id: "teleopSpeaker",
      phase: "teleop",
      label: "Speaker Notes",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 2,
    },
    {
      id: "teleopTrap",
      phase: "endgame",
      label: "Trap Notes",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 5,
    },
    {
      id: "endgameStage",
      phase: "endgame",
      label: "Stage Climb",
      type: "select",
      defaultValue: "None",
      options: ["None", "Park", "Onstage", "Harmony"],
      optionPoints: {
        None: 0,
        Park: 1,
        Onstage: 3,
        Harmony: 5,
      },
    },
  ],
};

export const SCHEMA_GENERIC_STARTER: GameConfig = {
  id: "generic-starter",
  name: "Generic / Custom Starter",
  year: 2026,
  description: "Clean starter template for offseason or custom game years",
  isBuiltIn: true,
  schemaVersion: "v1",
  branding: {
    title: "FRC TELEMETRY",
    teamLabel: "",
  },
  defaultEventCode: "2026off",
  defaultMatchType: "qm",
  fields: [
    {
      id: "autoMobility",
      phase: "auto",
      label: "Auto Mobility",
      type: "boolean",
      defaultValue: false,
      pointsWhenTrue: 3,
    },
    {
      id: "autoPieces",
      phase: "auto",
      label: "Auto Game Pieces",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 5,
    },
    {
      id: "teleopCycles",
      phase: "teleop",
      label: "Teleop Cycles",
      type: "counter",
      defaultValue: 0,
      min: 0,
      pointsPerUnit: 3,
    },
    {
      id: "defenseRating",
      phase: "teleop",
      label: "Defense Played",
      type: "select",
      defaultValue: "None",
      options: ["None", "Light", "Heavy"],
      optionPoints: {
        None: 0,
        Light: 0,
        Heavy: 0,
      },
    },
    {
      id: "endgameStatus",
      phase: "endgame",
      label: "Endgame Result",
      type: "select",
      defaultValue: "None",
      options: ["None", "Parked", "Climbed"],
      optionPoints: {
        None: 0,
        Parked: 2,
        Climbed: 10,
      },
    },
  ],
};

export function getBuiltInSchemas(): GameConfig[] {
  const defaultSchema: GameConfig = {
    ...GAME_CONFIG,
    id: GAME_CONFIG.id ?? DEFAULT_SCHEMA_ID,
    name: GAME_CONFIG.name ?? "2026 REBUILT",
    year: GAME_CONFIG.year ?? 2026,
    isBuiltIn: true,
  };
  return [
    defaultSchema,
    SCHEMA_2025_REEFSCAPE,
    SCHEMA_2024_CRESCENDO,
    SCHEMA_GENERIC_STARTER,
  ];
}

export const BUILT_IN_SCHEMAS: readonly GameConfig[] = getBuiltInSchemas();

export function slugifySchemaId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "custom-game";
}

function sanitizeSchemaText(raw: unknown, fallback = ""): string {
  if (typeof raw !== "string") return fallback;
  return raw.replace(/[|\r\n]+/g, " ").trim();
}

function isValidPhase(phase: unknown): phase is FieldPhase {
  return phase === "auto" || phase === "teleop" || phase === "endgame";
}

function isValidMatchType(mt: unknown): mt is MatchType {
  return mt === "qm" || mt === "p" || mt === "sf";
}

export function validateAndNormalizeSchema(
  input: unknown,
): { ok: true; schema: GameConfig } | { ok: false; error: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Schema must be a JSON object." };
  }
  const raw = input as Record<string, unknown>;

  const name = sanitizeSchemaText(raw.name);
  if (!name) {
    return { ok: false, error: "Schema name is required." };
  }

  const idSource = typeof raw.id === "string" && raw.id.trim() ? raw.id : name;
  const id = slugifySchemaId(idSource);
  if (!id || id === "default") {
    return { ok: false, error: "Schema id is invalid." };
  }

  const schemaVersion = sanitizeSchemaText(raw.schemaVersion, "v1").replace(/[^a-zA-Z0-9._-]/g, "") || "v1";
  const year =
    typeof raw.year === "number" && Number.isFinite(raw.year)
      ? Math.trunc(raw.year)
      : undefined;
  const description = sanitizeSchemaText(raw.description) || undefined;

  const rawBranding =
    raw.branding && typeof raw.branding === "object"
      ? (raw.branding as Record<string, unknown>)
      : {};
  const brandingTitle = sanitizeSchemaText(rawBranding.title, "FRC TELEMETRY") || "FRC TELEMETRY";
  const brandingTeamLabel = sanitizeSchemaText(rawBranding.teamLabel);

  const defaultEventCode =
    sanitizeSchemaText(raw.defaultEventCode, "2026custom").replace(/[^a-zA-Z0-9]/g, "") ||
    "2026custom";
  const defaultMatchType: MatchType = isValidMatchType(raw.defaultMatchType)
    ? raw.defaultMatchType
    : "qm";

  if (!Array.isArray(raw.fields) || raw.fields.length === 0) {
    return { ok: false, error: "Schema must define at least one field." };
  }

  const seenIds = new Set<string>();
  const normalizedFields: GameFieldConfig[] = [];

  for (let i = 0; i < raw.fields.length; i++) {
    const fRaw = raw.fields[i];
    if (!fRaw || typeof fRaw !== "object") {
      return { ok: false, error: `Field #${i + 1} is invalid.` };
    }
    const f = fRaw as Record<string, unknown>;
    const label = sanitizeSchemaText(f.label);
    if (!label) {
      return { ok: false, error: `Field #${i + 1} requires a label.` };
    }
    if (!isValidPhase(f.phase)) {
      return { ok: false, error: `Field "${label}" has an invalid phase.` };
    }
    if (f.type !== "counter" && f.type !== "boolean" && f.type !== "select") {
      return { ok: false, error: `Field "${label}" has an invalid type.` };
    }

    let fieldId = sanitizeSchemaText(f.id).replace(/[^a-zA-Z0-9_-]/g, "");
    if (!fieldId) {
      fieldId = slugifySchemaId(`${f.phase}_${label}`).replace(/-/g, "_");
    }
    if (seenIds.has(fieldId)) {
      return { ok: false, error: `Duplicate field ID "${fieldId}".` };
    }
    seenIds.add(fieldId);

    if (f.type === "counter") {
      const min =
        typeof f.min === "number" && Number.isFinite(f.min) ? Math.trunc(f.min) : 0;
      const max =
        typeof f.max === "number" && Number.isFinite(f.max)
          ? Math.max(min, Math.trunc(f.max))
          : undefined;
      const rawDef =
        typeof f.defaultValue === "number" && Number.isFinite(f.defaultValue)
          ? Math.trunc(f.defaultValue)
          : min;
      const defaultValue = max !== undefined ? Math.min(max, Math.max(min, rawDef)) : Math.max(min, rawDef);
      const pointsPerUnit =
        typeof f.pointsPerUnit === "number" && Number.isFinite(f.pointsPerUnit)
          ? f.pointsPerUnit
          : 0;

      normalizedFields.push({
        id: fieldId,
        phase: f.phase,
        label,
        type: "counter",
        defaultValue,
        min,
        ...(max !== undefined ? { max } : {}),
        pointsPerUnit,
      });
    } else if (f.type === "boolean") {
      const defaultValue = Boolean(f.defaultValue);
      const pointsWhenTrue =
        typeof f.pointsWhenTrue === "number" && Number.isFinite(f.pointsWhenTrue)
          ? f.pointsWhenTrue
          : 0;
      normalizedFields.push({
        id: fieldId,
        phase: f.phase,
        label,
        type: "boolean",
        defaultValue,
        pointsWhenTrue,
      });
    } else {
      const rawOptions = Array.isArray(f.options) ? f.options : [];
      const cleanOptions: string[] = [];
      for (const opt of rawOptions) {
        const cleaned = sanitizeSchemaText(opt);
        if (cleaned && !cleanOptions.includes(cleaned)) {
          cleanOptions.push(cleaned);
        }
      }
      if (cleanOptions.length === 0) {
        return { ok: false, error: `Select field "${label}" needs at least one option.` };
      }
      const rawDef = sanitizeSchemaText(f.defaultValue);
      const defaultValue: FieldValue = cleanOptions.includes(rawDef) ? rawDef : cleanOptions[0]!;
      const rawOptionPoints =
        f.optionPoints && typeof f.optionPoints === "object"
          ? (f.optionPoints as Record<string, unknown>)
          : {};
      const optionPoints: Record<string, number> = {};
      for (const opt of cleanOptions) {
        const pt = rawOptionPoints[opt];
        optionPoints[opt] = typeof pt === "number" && Number.isFinite(pt) ? pt : 0;
      }

      normalizedFields.push({
        id: fieldId,
        phase: f.phase,
        label,
        type: "select",
        defaultValue,
        options: cleanOptions,
        optionPoints,
      });
    }
  }

  return {
    ok: true,
    schema: {
      id,
      name,
      ...(year !== undefined ? { year } : {}),
      ...(description ? { description } : {}),
      isBuiltIn: false,
      schemaVersion,
      branding: {
        title: brandingTitle,
        teamLabel: brandingTeamLabel,
      },
      defaultEventCode,
      defaultMatchType,
      fields: normalizedFields,
    },
  };
}

export function loadCustomSchemas(): GameConfig[] {
  const raw = readJson<unknown>(SCHEMA_STORAGE_KEYS.customSchemas, []);
  if (!Array.isArray(raw)) return [];
  const builtInIds = new Set(getBuiltInSchemas().map((s) => getSchemaId(s)));
  const valid: GameConfig[] = [];
  for (const item of raw) {
    const res = validateAndNormalizeSchema(item);
    if (res.ok && !builtInIds.has(getSchemaId(res.schema))) {
      valid.push(res.schema);
    }
  }
  return valid;
}

export function saveCustomSchemas(schemas: GameConfig[]): void {
  writeJson(SCHEMA_STORAGE_KEYS.customSchemas, schemas);
}

export function getAllSchemas(customSchemas: readonly GameConfig[] = loadCustomSchemas()): GameConfig[] {
  const builtIns = getBuiltInSchemas();
  const builtInIds = new Set(builtIns.map((s) => getSchemaId(s)));
  const filteredCustom = customSchemas.filter((s) => !builtInIds.has(getSchemaId(s)));
  return [...builtIns, ...filteredCustom];
}

export function loadActiveSchemaId(): string {
  const saved = readJson<unknown>(SCHEMA_STORAGE_KEYS.activeSchemaId, DEFAULT_SCHEMA_ID);
  return typeof saved === "string" && saved.trim() ? saved : DEFAULT_SCHEMA_ID;
}

export function saveActiveSchemaId(schemaId: string): void {
  writeJson(SCHEMA_STORAGE_KEYS.activeSchemaId, schemaId);
}

export function getActiveSchema(
  allSchemas: readonly GameConfig[],
  activeId: string,
): GameConfig {
  const found = allSchemas.find((s) => getSchemaId(s) === activeId);
  if (found) return found;
  return allSchemas[0] ?? getBuiltInSchemas()[0]!;
}

export function getSchemaDisplayName(config: GameConfig): string {
  return config.name?.trim() || getSchemaId(config);
}

export function findSchemaByWireHeader(
  header: string,
  allSchemas: readonly GameConfig[],
): GameConfig | null {
  const normalized = header.trim();
  if (!normalized) return null;

  for (const schema of allSchemas) {
    if (getWireSchemaHeader(schema) === normalized) {
      return schema;
    }
    const id = getSchemaId(schema);
    if (
      (id === DEFAULT_SCHEMA_ID || id === "default") &&
      schema.schemaVersion === "v1" &&
      (normalized === "v1" || normalized === "2026-rebuilt:v1")
    ) {
      return schema;
    }
  }
  return null;
}

export function isConfigQrPayload(raw: string): boolean {
  return raw.trim().startsWith(CONFIG_QR_PREFIX);
}

export function encodeSchemaToQr(schema: GameConfig): string {
  const cleanPayload: Record<string, unknown> = {
    id: getSchemaId(schema),
    name: getSchemaDisplayName(schema),
    ...(schema.year !== undefined ? { year: schema.year } : {}),
    ...(schema.description ? { description: schema.description } : {}),
    schemaVersion: schema.schemaVersion,
    branding: schema.branding,
    defaultEventCode: schema.defaultEventCode,
    defaultMatchType: schema.defaultMatchType,
    fields: schema.fields,
  };
  return `${CONFIG_QR_PREFIX}${JSON.stringify(cleanPayload)}`;
}

export function decodeSchemaFromQr(
  raw: string,
): { ok: true; schema: GameConfig } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(CONFIG_QR_PREFIX)) {
    return { ok: false, error: "Not a config QR payload (missing CFG1| prefix)." };
  }
  const jsonPart = trimmed.slice(CONFIG_QR_PREFIX.length);
  return importSchemaFromJson(jsonPart);
}

export function exportSchemaToJson(schema: GameConfig): string {
  const cleanPayload: Record<string, unknown> = {
    id: getSchemaId(schema),
    name: getSchemaDisplayName(schema),
    ...(schema.year !== undefined ? { year: schema.year } : {}),
    ...(schema.description ? { description: schema.description } : {}),
    schemaVersion: schema.schemaVersion,
    branding: schema.branding,
    defaultEventCode: schema.defaultEventCode,
    defaultMatchType: schema.defaultMatchType,
    fields: schema.fields,
  };
  return JSON.stringify(cleanPayload, null, 2);
}

export function importSchemaFromJson(
  jsonText: string,
): { ok: true; schema: GameConfig } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: "Invalid schema JSON." };
  }
  return validateAndNormalizeSchema(parsed);
}

export function downloadSchemaJson(schema: GameConfig): void {
  const content = exportSchemaToJson(schema);
  const blob = new Blob([content], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `frc_schema_${slugifySchemaId(getSchemaId(schema))}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
