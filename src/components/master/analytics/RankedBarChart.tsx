import { useEffect, useState } from "react";
import type { TeamSummary } from "../../../analytics/teamStats";
import { GAME_CONFIG } from "../../../config/gameConfig";
import type { GameConfig } from "../../../types/match";

interface RankedBarChartProps {
  summaries: TeamSummary[];
  config?: GameConfig;
}

export function RankedBarChart({ summaries, config = GAME_CONFIG }: RankedBarChartProps) {
  const [metricId, setMetricId] = useState<string>("totalPoints");

  const numericFields = config.fields.filter(
    (f) => f.type === "counter" || f.type === "boolean",
  );

  useEffect(() => {
    if (metricId !== "totalPoints" && !numericFields.some((f) => f.id === metricId)) {
      setMetricId("totalPoints");
    }
  }, [config, metricId, numericFields]);

  const selectedField = numericFields.find((f) => f.id === metricId);

  function getMetricValue(team: TeamSummary): number {
    if (!selectedField) return team.avgTotal;
    const stat = team.fieldStats[selectedField.id];
    if (!stat) return 0;
    if (stat.type === "counter") return stat.avg;
    if (stat.type === "boolean") return stat.rate;
    return 0;
  }

  const ranked = [...summaries].sort((a, b) => getMetricValue(b) - getMetricValue(a));
  const maxValue =
    selectedField?.type === "boolean"
      ? 100
      : Math.max(1, ...ranked.map((t) => getMetricValue(t)));

  const rowHeight = 32;
  const labelWidth = 68;
  const valueWidth = 58;
  const chartWidth = 560;
  const barAreaWidth = chartWidth - labelWidth - valueWidth;
  const svgHeight = Math.max(80, ranked.length * rowHeight + 16);

  return (
    <div className="panel-card">
      <div className="chart-header">
        <div>
          <h3 style={{ margin: 0, fontSize: "0.98rem" }}>Ranked Team Comparison</h3>
          {metricId === "totalPoints" ? (
            <div className="chart-legend" style={{ marginTop: 6 }}>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: "var(--signal-auto)" }} />
                Auto
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: "var(--signal-teleop)" }} />
                Teleop
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: "var(--signal-endgame)" }} />
                Endgame
              </span>
            </div>
          ) : null}
        </div>

        <select
          aria-label="Ranked chart metric"
          className="select-input text-input--compact"
          style={{ width: "auto", minWidth: 210 }}
          value={metricId}
          onChange={(e) => setMetricId(e.target.value)}
        >
          <option value="totalPoints">Avg Total Points (Phase Split)</option>
          {numericFields.map((field) => (
            <option key={field.id} value={field.id}>
              {field.phase.toUpperCase()} — {field.label} (
              {field.type === "boolean" ? "%" : "Avg"})
            </option>
          ))}
        </select>
      </div>

      <div className="svg-chart-wrap">
        <svg
          viewBox={`0 0 ${chartWidth} ${svgHeight}`}
          width="100%"
          role="img"
          aria-label="Ranked team bar chart"
          style={{ display: "block", minWidth: 300 }}
        >
          {ranked.map((team, idx) => {
            const y = 8 + idx * rowHeight;
            const val = getMetricValue(team);
            const totalW = Math.max(0, (val / maxValue) * barAreaWidth);

            if (metricId === "totalPoints") {
              const autoW = team.avgTotal > 0 ? (team.avgAuto / maxValue) * barAreaWidth : 0;
              const teleopW = team.avgTotal > 0 ? (team.avgTeleop / maxValue) * barAreaWidth : 0;
              const endgameW =
                team.avgTotal > 0 ? (team.avgEndgame / maxValue) * barAreaWidth : 0;

              return (
                <g key={team.teamNumber}>
                  <text
                    x={0}
                    y={y + 16}
                    fill="#f4f4f6"
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="ui-monospace, monospace"
                  >
                    #{team.teamNumber}
                  </text>
                  <rect
                    x={labelWidth}
                    y={y + 3}
                    width={barAreaWidth}
                    height={18}
                    rx={3}
                    fill="#18181c"
                  />
                  <rect
                    x={labelWidth}
                    y={y + 3}
                    width={autoW}
                    height={18}
                    fill="#38bdf8"
                  />
                  <rect
                    x={labelWidth + autoW}
                    y={y + 3}
                    width={teleopW}
                    height={18}
                    fill="#f59e0b"
                  />
                  <rect
                    x={labelWidth + autoW + teleopW}
                    y={y + 3}
                    width={endgameW}
                    height={18}
                    fill="#a855f7"
                  />
                  <text
                    x={chartWidth - 4}
                    y={y + 16}
                    textAnchor="end"
                    fill="#f4f4f6"
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="ui-monospace, monospace"
                  >
                    {team.avgTotal.toFixed(1)}
                  </text>
                </g>
              );
            }

            return (
              <g key={team.teamNumber}>
                <text
                  x={0}
                  y={y + 16}
                  fill="#f4f4f6"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  #{team.teamNumber}
                </text>
                <rect
                  x={labelWidth}
                  y={y + 3}
                  width={barAreaWidth}
                  height={18}
                  rx={3}
                  fill="#18181c"
                />
                <rect
                  x={labelWidth}
                  y={y + 3}
                  width={totalW}
                  height={18}
                  rx={3}
                  fill="#e4e4e7"
                />
                <text
                  x={chartWidth - 4}
                  y={y + 16}
                  textAnchor="end"
                  fill="#f4f4f6"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  {selectedField?.type === "boolean" ? `${val}%` : val.toFixed(1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
