import { useState } from "react";
import type { TeamSummary } from "../../../analytics/teamStats";
import { GAME_CONFIG } from "../../../config/gameConfig";
import type { GameConfig } from "../../../types/match";

interface TeamLeaderboardProps {
  summaries: TeamSummary[];
  config?: GameConfig;
  onSelectTeam: (teamNumber: number) => void;
}

type SortKey = "teamNumber" | "matchesPlayed" | "avgTotal" | "avgAuto" | "avgTeleop" | "avgEndgame" | string;

export function TeamLeaderboard({
  summaries,
  config = GAME_CONFIG,
  onSelectTeam,
}: TeamLeaderboardProps) {
  const [sortKey, setSortKey] = useState<SortKey>("avgTotal");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  function handleSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(nextKey);
      setSortDir(nextKey === "teamNumber" ? "asc" : "desc");
    }
  }

  function getSortValue(summary: TeamSummary, key: SortKey): number | string {
    switch (key) {
      case "teamNumber":
        return summary.teamNumber;
      case "matchesPlayed":
        return summary.matchesPlayed;
      case "avgTotal":
        return summary.avgTotal;
      case "avgAuto":
        return summary.avgAuto;
      case "avgTeleop":
        return summary.avgTeleop;
      case "avgEndgame":
        return summary.avgEndgame;
      default: {
        const stat = summary.fieldStats[key];
        if (!stat) return 0;
        if (stat.type === "counter") return stat.avg;
        if (stat.type === "boolean") return stat.rate;
        return stat.topOption;
      }
    }
  }

  const sorted = [...summaries].sort((a, b) => {
    const av = getSortValue(a, sortKey);
    const bv = getSortValue(b, sortKey);
    const cmp =
      typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv));
    return sortDir === "asc" ? cmp : -cmp;
  });

  function renderSortIndicator(key: SortKey) {
    if (sortKey !== key) return "";
    return sortDir === "desc" ? " ▼" : " ▲";
  }

  return (
    <div className="panel-card">
      <div className="chart-header">
        <div>
          <h3 style={{ margin: 0, fontSize: "0.98rem" }}>Team Averages Leaderboard</h3>
          <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
            Click a column to sort · Click a team row for Deep-Dive
          </span>
        </div>
      </div>

      <div className="table-scroll">
        <table className="matches-table">
          <thead>
            <tr>
              <th>
                <button type="button" className="sort-btn" onClick={() => handleSort("teamNumber")}>
                  Team{renderSortIndicator("teamNumber")}
                </button>
              </th>
              <th>
                <button type="button" className="sort-btn" onClick={() => handleSort("matchesPlayed")}>
                  Matches{renderSortIndicator("matchesPlayed")}
                </button>
              </th>
              <th>
                <button type="button" className="sort-btn" onClick={() => handleSort("avgTotal")}>
                  Avg Pts{renderSortIndicator("avgTotal")}
                </button>
              </th>
              <th>
                <button type="button" className="sort-btn" onClick={() => handleSort("avgAuto")}>
                  Auto{renderSortIndicator("avgAuto")}
                </button>
              </th>
              <th>
                <button type="button" className="sort-btn" onClick={() => handleSort("avgTeleop")}>
                  Teleop{renderSortIndicator("avgTeleop")}
                </button>
              </th>
              <th>
                <button type="button" className="sort-btn" onClick={() => handleSort("avgEndgame")}>
                  Endgame{renderSortIndicator("avgEndgame")}
                </button>
              </th>
              {config.fields.map((field) => (
                <th key={field.id}>
                  <button type="button" className="sort-btn" onClick={() => handleSort(field.id)}>
                    {field.phase.toUpperCase()} {field.label}
                    {renderSortIndicator(field.id)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((team) => (
              <tr
                key={team.teamNumber}
                className="clickable-row"
                onClick={() => onSelectTeam(team.teamNumber)}
              >
                <td className="mono" style={{ fontWeight: 800 }}>
                  {team.teamNumber}
                </td>
                <td className="mono">{team.matchesPlayed}</td>
                <td className="mono" style={{ fontWeight: 800, color: "var(--text-primary)" }}>
                  {team.avgTotal.toFixed(1)}
                </td>
                <td className="mono" style={{ color: "var(--signal-auto)" }}>
                  {team.avgAuto.toFixed(1)}
                </td>
                <td className="mono" style={{ color: "var(--signal-teleop)" }}>
                  {team.avgTeleop.toFixed(1)}
                </td>
                <td className="mono" style={{ color: "var(--signal-endgame)" }}>
                  {team.avgEndgame.toFixed(1)}
                </td>
                {config.fields.map((field) => {
                  const stat = team.fieldStats[field.id];
                  if (!stat) return <td key={field.id}>—</td>;
                  if (stat.type === "counter") {
                    return (
                      <td key={field.id} className="mono">
                        {stat.avg.toFixed(1)} <span style={{ color: "var(--text-muted)" }}>(max {stat.max})</span>
                      </td>
                    );
                  }
                  if (stat.type === "boolean") {
                    return (
                      <td key={field.id} className="mono">
                        {stat.rate}%
                      </td>
                    );
                  }
                  return <td key={field.id}>{stat.topOption}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
