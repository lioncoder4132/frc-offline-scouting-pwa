import { useMemo, useState } from "react";
import { computeTeamStats } from "../../../analytics/teamStats";
import { GAME_CONFIG } from "../../../config/gameConfig";
import type { MatchRecord, PointWeights } from "../../../types/match";
import { AlliancePicker } from "./AlliancePicker";
import { PointWeightsEditor } from "./PointWeightsEditor";
import { RankedBarChart } from "./RankedBarChart";
import { TeamDeepDive } from "./TeamDeepDive";
import { TeamLeaderboard } from "./TeamLeaderboard";

interface AnalyticsWorkspaceProps {
  records: MatchRecord[];
  weights: PointWeights;
  onChangeWeights: (next: PointWeights) => void;
  onResetWeights: () => void;
}

type AnalyticsSubView = "overview" | "deepdive" | "alliance";

export function AnalyticsWorkspace({
  records,
  weights,
  onChangeWeights,
  onResetWeights,
}: AnalyticsWorkspaceProps) {
  const [subView, setSubView] = useState<AnalyticsSubView>("overview");
  const [selectedTeam, setSelectedTeam] = useState<number | null>(null);

  const summaries = useMemo(
    () => computeTeamStats(records, weights, GAME_CONFIG),
    [records, weights],
  );

  if (records.length === 0) {
    return (
      <div className="panel-card">
        <h2 style={{ margin: "0 0 6px", fontSize: "1.05rem" }}>Pit Analytics</h2>
        <p style={{ margin: 0, color: "var(--text-muted)" }}>
          Scan or import match QR codes to unlock team leaderboards, ranked charts, match trends,
          and the 3-team alliance picker.
        </p>
      </div>
    );
  }

  const topTeam = summaries[0];

  function handleSelectTeam(teamNumber: number) {
    setSelectedTeam(teamNumber);
    setSubView("deepdive");
  }

  return (
    <div className="analytics-panel">
      <div className="kpi-strip">
        <div className="kpi-card">
          <div className="kpi-card__label">Teams Scouted</div>
          <div className="kpi-card__value">{summaries.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">Matches Logged</div>
          <div className="kpi-card__value">{records.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">Top Team Avg</div>
          <div className="kpi-card__value">
            {topTeam ? `#${topTeam.teamNumber} (${topTeam.avgTotal.toFixed(1)})` : "—"}
          </div>
        </div>
      </div>

      <PointWeightsEditor
        weights={weights}
        onChangeWeights={onChangeWeights}
        onResetDefaults={onResetWeights}
      />

      <div className="subview-tabs" role="tablist" aria-label="Analytics views">
        <button
          type="button"
          role="tab"
          aria-selected={subView === "overview"}
          className={`subview-tab ${subView === "overview" ? "subview-tab--active" : ""}`}
          onClick={() => setSubView("overview")}
        >
          Overview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === "deepdive"}
          className={`subview-tab ${subView === "deepdive" ? "subview-tab--active" : ""}`}
          onClick={() => setSubView("deepdive")}
        >
          Team Deep-Dive
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === "alliance"}
          className={`subview-tab ${subView === "alliance" ? "subview-tab--active" : ""}`}
          onClick={() => setSubView("alliance")}
        >
          Alliance Picker
        </button>
      </div>

      {subView === "overview" ? (
        <div className="field-stack">
          <RankedBarChart summaries={summaries} />
          <TeamLeaderboard summaries={summaries} onSelectTeam={handleSelectTeam} />
        </div>
      ) : null}

      {subView === "deepdive" ? (
        <TeamDeepDive
          summaries={summaries}
          selectedTeamNumber={selectedTeam}
          onSelectTeamNumber={setSelectedTeam}
        />
      ) : null}

      {subView === "alliance" ? <AlliancePicker summaries={summaries} /> : null}
    </div>
  );
}
