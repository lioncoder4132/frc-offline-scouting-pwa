export type Alliance = "R" | "B";
export type MatchType = "qm" | "p" | "sf";
export type FieldPhase = "auto" | "teleop" | "endgame";
export type FieldValue = number | boolean | string;

export interface AppBranding {
  title: string;
  teamLabel?: string;
}

export interface GameFieldConfig {
  id: string;
  phase: FieldPhase;
  label: string;
  type: "counter" | "boolean" | "select";
  defaultValue: FieldValue;
  min?: number;
  max?: number;
  options?: readonly string[];
  pointsPerUnit?: number;
  pointsWhenTrue?: number;
  optionPoints?: Record<string, number>;
}

export type PointWeights = Record<string, number | Record<string, number>>;

export interface GameConfig {
  id?: string;
  name?: string;
  year?: number;
  description?: string;
  isBuiltIn?: boolean;
  schemaVersion: string;
  branding: AppBranding;
  defaultEventCode: string;
  defaultMatchType: MatchType;
  fields: readonly GameFieldConfig[];
}

export interface MatchRecord {
  schemaVersion: string;
  matchKey: string;
  scouterName: string;
  matchNumber: number;
  teamNumber: number;
  alliance: Alliance;
  fields: Record<string, FieldValue>;
  notes: string;
  updatedAt: number;
  synced?: boolean;
}

export interface FieldDiff {
  fieldId: string;
  label: string;
  existingValue: string;
  incomingValue: string;
}

export type ParseResult =
  | { ok: true; record: MatchRecord }
  | { ok: false; error: string };
