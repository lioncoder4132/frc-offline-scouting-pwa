import { useState } from "react";
import {
  computeAllianceProjection,
  type TeamSummary,
} from "../../../analytics/teamStats";

interface AlliancePickerProps {
  summaries: TeamSummary[];
}

export function AlliancePicker({ summaries }: AlliancePickerProps) {
  const [slot1, setSlot1] = useState<number | null>(summaries[0]?.teamNumber ?? null);
  const [slot2, setSlot2] = useState<number | null>(summaries[1]?.teamNumber ?? null);
  const [slot3, setSlot3] = useState<number | null>(summaries[2]?.teamNumber ?? null);

  const projection = computeAllianceProjection([slot1, slot2, slot3], summaries);
  const denom = Math.max(1, projection.total);
  const autoPct = (projection.auto / denom) * 100;
  const teleopPct = (projection.teleop / denom) * 100;
  const endgamePct = (projection.endgame / denom) * 100;

  function renderSlot(
    id: string,
    label: string,
    value: number | null,
    onChange: (next: number | null) => void,
  ) {
    return (
      <div>
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <select
          id={id}
          className="select-input text-input--compact mono"
          value={value === null ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        >
          <option value="">-- Select Team --</option>
          {summaries.map((t) => (
            <option key={t.teamNumber} value={t.teamNumber}>
              Team {t.teamNumber} ({t.avgTotal.toFixed(1)} pts)
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="field-stack">
      <div className="panel-card">
        <h3 style={{ margin: "0 0 10px", fontSize: "0.98rem" }}>3-Team Alliance Picker</h3>
        <div className="alliance-slots-grid">
          {renderSlot("alliance-slot-1", "Robot 1 (Captain)", slot1, setSlot1)}
          {renderSlot("alliance-slot-2", "Robot 2 (Pick 1)", slot2, setSlot2)}
          {renderSlot("alliance-slot-3", "Robot 3 (Pick 2)", slot3, setSlot3)}
        </div>
      </div>

      <div className="panel-card field-stack" data-testid="alliance-projection-card">
        <div className="kpi-strip">
          <div className="kpi-card">
            <div className="kpi-card__label">Projected Total</div>
            <div className="kpi-card__value">{projection.total.toFixed(1)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-card__label">Auto / Teleop</div>
            <div className="kpi-card__value">
              {projection.auto.toFixed(1)} / {projection.teleop.toFixed(1)}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-card__label">Endgame</div>
            <div className="kpi-card__value">{projection.endgame.toFixed(1)}</div>
          </div>
        </div>

        <div>
          <div className="chart-legend" style={{ marginBottom: 6 }}>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "var(--signal-auto)" }} />
              Auto {projection.auto.toFixed(1)}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "var(--signal-teleop)" }} />
              Teleop {projection.teleop.toFixed(1)}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "var(--signal-endgame)" }} />
              Endgame {projection.endgame.toFixed(1)}
            </span>
          </div>
          <div className="stacked-phase-bar" aria-label="Projected alliance score breakdown">
            <div style={{ width: `${autoPct}%`, background: "var(--signal-auto)" }} />
            <div style={{ width: `${teleopPct}%`, background: "var(--signal-teleop)" }} />
            <div style={{ width: `${endgamePct}%`, background: "var(--signal-endgame)" }} />
          </div>
        </div>

        {projection.teams.length > 0 ? (
          <div className="table-scroll">
            <table className="matches-table">
              <thead>
                <tr>
                  <th>Team</th>
                  <th>Matches</th>
                  <th>Auto</th>
                  <th>Teleop</th>
                  <th>Endgame</th>
                  <th>Avg Total</th>
                </tr>
              </thead>
              <tbody>
                {projection.teams.map((t) => (
                  <tr key={t.teamNumber}>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {t.teamNumber}
                    </td>
                    <td className="mono">{t.matchesPlayed}</td>
                    <td className="mono">{t.avgAuto.toFixed(1)}</td>
                    <td className="mono">{t.avgTeleop.toFixed(1)}</td>
                    <td className="mono">{t.avgEndgame.toFixed(1)}</td>
                    <td className="mono" style={{ fontWeight: 800 }}>
                      {t.avgTotal.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            Select one or more scouted teams to project combined alliance scoring.
          </p>
        )}
      </div>
    </div>
  );
}
