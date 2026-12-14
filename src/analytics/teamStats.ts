import { GAME_CONFIG } from "../config/gameConfig";
import type {
  Alliance,
  FieldValue,
  GameConfig,
  GameFieldConfig,
  MatchRecord,
  PointWeights,
} from "../types/match";

export interface PhaseScore {
  auto: number;
  teleop: number;
  endgame: number;
  total: number;
}

export type FieldSummaryStat =
  | { type: "counter"; avg: number; max: number; min: number; total: number }
  | { type: "boolean"; rate: number; trueCount: number }
  | { type: "select"; distribution: Record<string, number>; topOption: string };

export interface TeamMatchPoint {
  matchNumber: number;
  matchKey: string;
  alliance: Alliance;
  scouterName: string;
  scores: PhaseScore;
  fields: Record<string, FieldValue>;
  notes: string;
}

export interface TeamSummary {
  teamNumber: number;
  matchesPlayed: number;
  avgAuto: number;
  avgTeleop: number;
  avgEndgame: number;
  avgTotal: number;
  maxTotal: number;
  minTotal: number;
  fieldStats: Record<string, FieldSummaryStat>;
  matches: TeamMatchPoint[];
}

export interface AllianceProjection {
  teams: TeamSummary[];
  auto: number;
  teleop: number;
  endgame: number;
  total: number;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function getFieldPoints(
  field: GameFieldConfig,
  value: FieldValue | undefined,
  weights: PointWeights,
): number {
  const effective = value === undefined ? field.defaultValue : value;
  const weight = weights[field.id];

  if (field.type === "counter") {
    const num = typeof effective === "number" ? effective : Number(effective);
    const mult = typeof weight === "number" ? weight : (field.pointsPerUnit ?? 0);
    return Number.isFinite(num) ? num * mult : 0;
  }

  if (field.type === "boolean") {
    const pts = typeof weight === "number" ? weight : (field.pointsWhenTrue ?? 0);
    return effective ? pts : 0;
  }

  const key = String(effective);
  if (typeof weight === "object" && weight !== null) {
    return weight[key] ?? 0;
  }
  return field.optionPoints?.[key] ?? 0;
}

export function computeMatchScore(
  record: MatchRecord,
  weights: PointWeights,
  config: GameConfig = GAME_CONFIG,
): PhaseScore {
  let auto = 0;
  let teleop = 0;
  let endgame = 0;

  for (const field of config.fields) {
    const pts = getFieldPoints(field, record.fields[field.id], weights);
    if (field.phase === "auto") auto += pts;
    else if (field.phase === "teleop") teleop += pts;
    else endgame += pts;
  }

  return {
    auto: round1(auto),
    teleop: round1(teleop),
    endgame: round1(endgame),
    total: round1(auto + teleop + endgame),
  };
}

export function computeTeamStats(
  records: MatchRecord[],
  weights: PointWeights,
  config: GameConfig = GAME_CONFIG,
): TeamSummary[] {
  const byTeam = new Map<number, MatchRecord[]>();
  for (const rec of records) {
    const list = byTeam.get(rec.teamNumber) ?? [];
    list.push(rec);
    byTeam.set(rec.teamNumber, list);
  }

  const summaries: TeamSummary[] = [];

  for (const [teamNumber, teamRecords] of byTeam.entries()) {
    const sortedRecords = [...teamRecords].sort((a, b) => a.matchNumber - b.matchNumber);
    const matches: TeamMatchPoint[] = sortedRecords.map((rec) => ({
      matchNumber: rec.matchNumber,
      matchKey: rec.matchKey,
      alliance: rec.alliance,
      scouterName: rec.scouterName,
      scores: computeMatchScore(rec, weights, config),
      fields: rec.fields,
      notes: rec.notes,
    }));

    const count = matches.length;
    let sumAuto = 0;
    let sumTeleop = 0;
    let sumEndgame = 0;
    let sumTotal = 0;
    let maxTotal = -Infinity;
    let minTotal = Infinity;

    for (const m of matches) {
      sumAuto += m.scores.auto;
      sumTeleop += m.scores.teleop;
      sumEndgame += m.scores.endgame;
      sumTotal += m.scores.total;
      if (m.scores.total > maxTotal) maxTotal = m.scores.total;
      if (m.scores.total < minTotal) minTotal = m.scores.total;
    }

    const fieldStats: Record<string, FieldSummaryStat> = {};
    for (const field of config.fields) {
      if (field.type === "counter") {
        let total = 0;
        let max = -Infinity;
        let min = Infinity;
        for (const m of matches) {
          const raw = m.fields[field.id] ?? field.defaultValue;
          const num = typeof raw === "number" ? raw : Number(raw) || 0;
          total += num;
          if (num > max) max = num;
          if (num < min) min = num;
        }
        fieldStats[field.id] = {
          type: "counter",
          avg: round1(total / count),
          max,
          min,
          total,
        };
      } else if (field.type === "boolean") {
        let trueCount = 0;
        for (const m of matches) {
          if (Boolean(m.fields[field.id] ?? field.defaultValue)) {
            trueCount++;
          }
        }
        fieldStats[field.id] = {
          type: "boolean",
          rate: Math.round((trueCount / count) * 100),
          trueCount,
        };
      } else {
        const distribution: Record<string, number> = {};
        for (const opt of field.options ?? []) {
          distribution[opt] = 0;
        }
        for (const m of matches) {
          const val = String(m.fields[field.id] ?? field.defaultValue);
          distribution[val] = (distribution[val] ?? 0) + 1;
        }
        let topOption = String(field.defaultValue);
        let topCount = -1;
        for (const [opt, c] of Object.entries(distribution)) {
          if (c > topCount) {
            topCount = c;
            topOption = opt;
          }
        }
        fieldStats[field.id] = {
          type: "select",
          distribution,
          topOption,
        };
      }
    }

    summaries.push({
      teamNumber,
      matchesPlayed: count,
      avgAuto: round1(sumAuto / count),
      avgTeleop: round1(sumTeleop / count),
      avgEndgame: round1(sumEndgame / count),
      avgTotal: round1(sumTotal / count),
      maxTotal: round1(maxTotal),
      minTotal: round1(minTotal),
      fieldStats,
      matches,
    });
  }

  return summaries.sort((a, b) => {
    if (b.avgTotal !== a.avgTotal) return b.avgTotal - a.avgTotal;
    return a.teamNumber - b.teamNumber;
  });
}

export function computeAllianceProjection(
  selectedTeamNumbers: (number | null)[],
  summaries: TeamSummary[],
): AllianceProjection {
  const seen = new Set<number>();
  const teams: TeamSummary[] = [];

  for (const num of selectedTeamNumbers) {
    if (num === null || seen.has(num)) continue;
    const found = summaries.find((s) => s.teamNumber === num);
    if (found) {
      seen.add(num);
      teams.push(found);
    }
  }

  let auto = 0;
  let teleop = 0;
  let endgame = 0;
  for (const t of teams) {
    auto += t.avgAuto;
    teleop += t.avgTeleop;
    endgame += t.avgEndgame;
  }

  return {
    teams,
    auto: round1(auto),
    teleop: round1(teleop),
    endgame: round1(endgame),
    total: round1(auto + teleop + endgame),
  };
}
