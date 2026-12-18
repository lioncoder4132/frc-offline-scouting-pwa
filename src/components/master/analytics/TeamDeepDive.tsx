import { useEffect, useState } from "react";
import type { TeamMatchPoint, TeamSummary } from "../../../analytics/teamStats";
import { GAME_CONFIG } from "../../../config/gameConfig";
import type { GameConfig } from "../../../types/match";

interface TeamDeepDiveProps {
  summaries: TeamSummary[];
  config?: GameConfig;
  selectedTeamNumber: number | null;
  onSelectTeamNumber: (teamNumber: number) => void;
}

const SERIES_COLORS = ["#f4f4f6", "#38bdf8", "#f59e0b"];

export function TeamDeepDive({
  summaries,
  config = GAME_CONFIG,
  selectedTeamNumber,
  onSelectTeamNumber,
}: TeamDeepDiveProps) {
  const [compareA, setCompareA] = useState<number | "">("");
  const [compareB, setCompareB] = useState<number | "">("");
  const [trendMetric, setTrendMetric] = useState<string>("totalPoints");

  const counterFields = config.fields.filter((f) => f.type === "counter");

  useEffect(() => {
    if (trendMetric !== "totalPoints" && !counterFields.some((f) => f.id === trendMetric)) {
      setTrendMetric("totalPoints");
    }
  }, [config, trendMetric, counterFields]);

  const primaryTeam =
    summaries.find((t) => t.teamNumber === selectedTeamNumber) ?? summaries[0];

  useEffect(() => {
    if (primaryTeam && selectedTeamNumber !== primaryTeam.teamNumber) {
      onSelectTeamNumber(primaryTeam.teamNumber);
    }
  }, [primaryTeam, selectedTeamNumber, onSelectTeamNumber]);

  if (!primaryTeam) return null;

  const activeTeams: TeamSummary[] = [primaryTeam];
  const compTeamA =
    compareA !== "" && compareA !== primaryTeam.teamNumber
      ? summaries.find((t) => t.teamNumber === compareA)
      : undefined;
  const compTeamB =
    compareB !== "" && compareB !== primaryTeam.teamNumber && compareB !== compareA
      ? summaries.find((t) => t.teamNumber === compareB)
      : undefined;
  if (compTeamA) activeTeams.push(compTeamA);
  if (compTeamB) activeTeams.push(compTeamB);

  function getPointValue(matchPoint: TeamMatchPoint): number {
    if (trendMetric === "totalPoints") return matchPoint.scores.total;
    const raw = matchPoint.fields[trendMetric];
    return typeof raw === "number" ? raw : Number(raw) || 0;
  }

  const maxMatches = Math.max(1, ...activeTeams.map((t) => t.matches.length));
  const allValues = activeTeams.flatMap((t) => t.matches.map(getPointValue));
  const maxY = Math.max(1, ...allValues);

  const svgW = 560;
  const svgH = 210;
  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  function xForIndex(idx: number): number {
    if (maxMatches <= 1) return padL + plotW / 2;
    return padL + (idx / (maxMatches - 1)) * plotW;
  }

  function yForVal(val: number): number {
    return padT + plotH - (val / maxY) * plotH;
  }

  return (
    <div className="field-stack">
      <div className="panel-card">
        <div className="alliance-slots-grid">
          <div>
            <label className="field-label" htmlFor="deepdive-primary-team">
              Primary Team
            </label>
            <select
              id="deepdive-primary-team"
              className="select-input text-input--compact mono"
              value={primaryTeam.teamNumber}
              onChange={(e) => onSelectTeamNumber(Number(e.target.value))}
            >
              {summaries.map((t) => (
                <option key={t.teamNumber} value={t.teamNumber}>
                  Team {t.teamNumber} ({t.matchesPlayed}m)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="deepdive-compare-a">
              Compare With
            </label>
            <select
              id="deepdive-compare-a"
              className="select-input text-input--compact mono"
              value={compareA}
              onChange={(e) =>
                setCompareA(e.target.value === "" ? "" : Number(e.target.value))
              }
            >
              <option value="">None</option>
              {summaries
                .filter((t) => t.teamNumber !== primaryTeam.teamNumber)
                .map((t) => (
                  <option key={t.teamNumber} value={t.teamNumber}>
                    Team {t.teamNumber}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="deepdive-compare-b">
              Compare With (2)
            </label>
            <select
              id="deepdive-compare-b"
              className="select-input text-input--compact mono"
              value={compareB}
              onChange={(e) =>
                setCompareB(e.target.value === "" ? "" : Number(e.target.value))
              }
            >
              <option value="">None</option>
              {summaries
                .filter((t) => t.teamNumber !== primaryTeam.teamNumber && t.teamNumber !== compareA)
                .map((t) => (
                  <option key={t.teamNumber} value={t.teamNumber}>
                    Team {t.teamNumber}
                  </option>
                ))}
            </select>
          </div>
        </div>
      </div>

      <div className="panel-card">
        <div className="chart-header">
          <div>
            <h3 style={{ margin: 0, fontSize: "0.98rem" }}>Match-by-Match Trend</h3>
            <div className="chart-legend" style={{ marginTop: 6 }}>
              {activeTeams.map((team, idx) => (
                <span key={team.teamNumber} className="legend-item">
                  <span
                    className="legend-swatch"
                    style={{ background: SERIES_COLORS[idx] ?? "#f4f4f6" }}
                  />
                  #{team.teamNumber}
                </span>
              ))}
            </div>
          </div>

          <select
            aria-label="Trend line metric"
            className="select-input text-input--compact"
            style={{ width: "auto", minWidth: 190 }}
            value={trendMetric}
            onChange={(e) => setTrendMetric(e.target.value)}
          >
            <option value="totalPoints">Total Match Points</option>
            {counterFields.map((field) => (
              <option key={field.id} value={field.id}>
                {field.phase.toUpperCase()} — {field.label}
              </option>
            ))}
          </select>
        </div>

        <div className="svg-chart-wrap">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            width="100%"
            role="img"
            aria-label="Match-by-match team trend chart"
            style={{ display: "block", minWidth: 300 }}
          >
            {[0, 0.5, 1].map((ratio) => {
              const val = Math.round(maxY * ratio * 10) / 10;
              const y = yForVal(val);
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="#24242b"
                    strokeDasharray={ratio === 0 ? undefined : "3 3"}
                  />
                  <text
                    x={padL - 6}
                    y={y + 4}
                    textAnchor="end"
                    fill="#71717a"
                    fontSize="10"
                    fontFamily="ui-monospace, monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {Array.from({ length: maxMatches }).map((_, idx) => (
              <text
                key={idx}
                x={xForIndex(idx)}
                y={svgH - 8}
                textAnchor="middle"
                fill="#71717a"
                fontSize="10"
                fontFamily="ui-monospace, monospace"
              >
                M{idx + 1}
              </text>
            ))}

            {activeTeams.map((team, tIdx) => {
              const color = SERIES_COLORS[tIdx] ?? "#f4f4f6";
              const points = team.matches
                .map((m, idx) => `${xForIndex(idx)},${yForVal(getPointValue(m))}`)
                .join(" ");

              return (
                <g key={team.teamNumber}>
                  {team.matches.length > 1 ? (
                    <polyline
                      fill="none"
                      stroke={color}
                      strokeWidth="2.5"
                      points={points}
                    />
                  ) : null}
                  {team.matches.map((m, idx) => (
                    <circle
                      key={m.matchKey}
                      cx={xForIndex(idx)}
                      cy={yForVal(getPointValue(m))}
                      r="4"
                      fill={color}
                      stroke="#09090b"
                      strokeWidth="1.5"
                    />
                  ))}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="panel-card">
        <h3 style={{ margin: "0 0 10px", fontSize: "0.98rem" }}>Side-by-Side Breakdown</h3>
        <div className="table-scroll">
          <table className="matches-table">
            <thead>
              <tr>
                <th>Metric</th>
                {activeTeams.map((t) => (
                  <th key={t.teamNumber} className="mono">
                    Team {t.teamNumber}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Matches Scouted</td>
                {activeTeams.map((t) => (
                  <td key={t.teamNumber} className="mono">
                    {t.matchesPlayed}
                  </td>
                ))}
              </tr>
              <tr>
                <td>Avg Total Points (Max)</td>
                {activeTeams.map((t) => (
                  <td key={t.teamNumber} className="mono" style={{ fontWeight: 800 }}>
                    {t.avgTotal.toFixed(1)} ({t.maxTotal.toFixed(1)})
                  </td>
                ))}
              </tr>
              <tr>
                <td>Avg Auto / Teleop / Endgame</td>
                {activeTeams.map((t) => (
                  <td key={t.teamNumber} className="mono">
                    {t.avgAuto.toFixed(1)} / {t.avgTeleop.toFixed(1)} / {t.avgEndgame.toFixed(1)}
                  </td>
                ))}
              </tr>
              {config.fields.map((field) => (
                <tr key={field.id}>
                  <td>
                    {field.phase.toUpperCase()} — {field.label}
                  </td>
                  {activeTeams.map((t) => {
                    const stat = t.fieldStats[field.id];
                    if (!stat) return <td key={t.teamNumber}>—</td>;
                    if (stat.type === "counter") {
                      return (
                        <td key={t.teamNumber} className="mono">
                          {stat.avg.toFixed(1)} avg (max {stat.max})
                        </td>
                      );
                    }
                    if (stat.type === "boolean") {
                      return (
                        <td key={t.teamNumber} className="mono">
                          {stat.rate}% ({stat.trueCount}/{t.matchesPlayed})
                        </td>
                      );
                    }
                    return (
                      <td key={t.teamNumber}>
                        {stat.topOption}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel-card">
        <h3 style={{ margin: "0 0 10px", fontSize: "0.98rem" }}>
          Scouter Notes — Team {primaryTeam.teamNumber}
        </h3>
        <div className="notes-feed">
          {primaryTeam.matches.map((m) => (
            <div key={m.matchKey} className="notes-feed__item">
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span className="mono" style={{ fontWeight: 700 }}>
                  Match {m.matchNumber} · {m.alliance === "R" ? "Red" : "Blue"}
                </span>
                <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  {m.scouterName} · {m.scores.total.toFixed(1)} pts
                </span>
              </div>
              <div style={{ color: m.notes ? "var(--text-primary)" : "var(--text-muted)" }}>
                {m.notes || "No notes recorded."}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
