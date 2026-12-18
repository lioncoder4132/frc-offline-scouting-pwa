import { useEffect, useReducer, useState } from "react";
import { getSchemaId } from "../../config/gameConfig";
import {
  decodeSchemaFromQr,
  getSchemaDisplayName,
  isConfigQrPayload,
} from "../../config/schemaRegistry";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import {
  createInitialMasterState,
  masterReducer,
  persistingMasterReducer,
} from "../../state/masterStore";
import {
  loadPointWeights,
  resetPointWeights,
  savePointWeights,
} from "../../storage/localStore";
import type { GameConfig, PointWeights } from "../../types/match";
import { playScanBeep } from "../../utils/beep";
import { ConflictModal } from "./ConflictModal";
import { ManualImportBox } from "./ManualImportBox";
import { MatchesTable } from "./MatchesTable";
import { WebcamScanner } from "./WebcamScanner";
import { AnalyticsWorkspace } from "./analytics/AnalyticsWorkspace";

type DesktopWorkspaceTab = "matches" | "analytics";
type MobileWorkspaceTab = "scanner" | "matches" | "analytics";

interface MasterDashboardProps {
  activeSchema: GameConfig;
  allSchemas: readonly GameConfig[];
  onSwitchSchema: (schemaId: string) => boolean;
  onImportCustomSchema: (schema: GameConfig) => void;
}

export function MasterDashboard({
  activeSchema,
  allSchemas,
  onSwitchSchema,
  onImportCustomSchema,
}: MasterDashboardProps) {
  const [state, dispatch] = useReducer(
    persistingMasterReducer,
    activeSchema,
    createInitialMasterState,
  );
  const [muted, setMuted] = useState(false);
  const [weights, setWeights] = useState<PointWeights>(() => loadPointWeights(activeSchema));
  const [desktopTab, setDesktopTab] = useState<DesktopWorkspaceTab>("matches");
  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>("scanner");

  const isMobileMaster = useMediaQuery("(max-width: 1023px)");

  useEffect(() => {
    if (getSchemaId(state.config) !== getSchemaId(activeSchema)) {
      dispatch({ type: "SWITCH_SCHEMA", config: activeSchema });
      setWeights(loadPointWeights(activeSchema));
    }
  }, [activeSchema, state.config]);

  function handleIngestWire(raw: string) {
    if (isConfigQrPayload(raw)) {
      const decoded = decodeSchemaFromQr(raw);
      if (decoded.ok) {
        onImportCustomSchema(decoded.schema);
        if (!muted) playScanBeep("saved");
        dispatch({
          type: "SET_BANNER",
          banner: {
            kind: "saved",
            message: `Imported schema config "${getSchemaDisplayName(decoded.schema)}"!`,
          },
        });
      } else {
        if (!muted) playScanBeep("error");
        dispatch({
          type: "SET_BANNER",
          banner: {
            kind: "error",
            message: `Invalid Config QR: ${decoded.error}`,
          },
        });
      }
      return;
    }

    const action = { type: "INGEST_WIRE" as const, raw, availableSchemas: allSchemas };
    const next = masterReducer(state, action);
    if (!muted && next.statusBanner.kind !== "idle") {
      playScanBeep(next.statusBanner.kind);
    }
    dispatch(action);
  }

  function handleSwitchFromMismatch(targetSchema: GameConfig, rawWire: string) {
    const switched = onSwitchSchema(getSchemaId(targetSchema));
    if (!switched) {
      dispatch({
        type: "SET_BANNER",
        banner: {
          kind: "error",
          message:
            "Cannot switch schemas while Scouter mode has an in-progress match draft. Finish or discard it first.",
        },
      });
      return;
    }
    dispatch({ type: "SWITCH_SCHEMA", config: targetSchema });
    setWeights(loadPointWeights(targetSchema));
    const freshState = createInitialMasterState(targetSchema);
    const reIngest = masterReducer(freshState, {
      type: "INGEST_WIRE",
      raw: rawWire,
      availableSchemas: allSchemas,
    });
    if (!muted && reIngest.statusBanner.kind !== "idle") {
      playScanBeep(reIngest.statusBanner.kind);
    }
    dispatch({ type: "INGEST_WIRE", raw: rawWire, availableSchemas: allSchemas });
  }

  function handleChangeWeights(next: PointWeights) {
    setWeights(next);
    savePointWeights(next, activeSchema);
  }

  function handleResetWeights() {
    setWeights(resetPointWeights(activeSchema));
  }

  const mismatchSchema = state.schemaMismatch?.matchedSchema;

  const statusBanner = (
    <div
      className={`status-banner status-banner--${state.statusBanner.kind}`}
      role="status"
      aria-live="polite"
    >
      <div className="status-banner__row">
        <span>{state.statusBanner.message}</span>
        {mismatchSchema && state.schemaMismatch ? (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() =>
              handleSwitchFromMismatch(mismatchSchema, state.schemaMismatch!.rawWire)
            }
          >
            Switch to {getSchemaDisplayName(mismatchSchema)}
          </button>
        ) : null}
      </div>
    </div>
  );

  const totalBurstScans =
    state.burstStats.saved +
    state.burstStats.duplicate +
    state.burstStats.conflict +
    state.burstStats.error;

  const burstFeedPanel = (
    <div className="panel-card burst-feed-card" aria-label="Live Burst Sync Log">
      <div className="burst-feed-card__head">
        <span className="field-label" style={{ marginBottom: 0 }}>
          Burst Session Stats
        </span>
        {totalBurstScans > 0 && (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => dispatch({ type: "RESET_BURST_STATS" })}
          >
            Reset
          </button>
        )}
      </div>

      <div className="burst-stat-chips">
        <span className="burst-chip burst-chip--saved mono">
          Saved: {state.burstStats.saved}
        </span>
        <span className="burst-chip burst-chip--dup mono">
          Dup: {state.burstStats.duplicate}
        </span>
        <span className="burst-chip burst-chip--conflict mono">
          Conflict: {state.burstStats.conflict}
        </span>
        <span className="burst-chip burst-chip--error mono">
          Err: {state.burstStats.error}
        </span>
      </div>

      {state.recentScans.length > 0 && (
        <div className="recent-scans-list">
          {state.recentScans.slice(0, 6).map((entry) => (
            <div key={entry.id} className="recent-scan-row">
              <span className="mono" style={{ fontWeight: 700 }}>
                {entry.label}
              </span>
              <span className={`recent-scan-tag recent-scan-tag--${entry.kind}`}>
                {entry.detail}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const scannerPanel = (
    <div className="master-left">
      <WebcamScanner
        paused={state.pendingConflict !== null}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onScanWire={handleIngestWire}
      />
      {statusBanner}
      {burstFeedPanel}
      <ManualImportBox
        onImportWire={handleIngestWire}
        onImportJson={(jsonText) =>
          dispatch({ type: "IMPORT_JSON_BACKUP", jsonText })
        }
      />
    </div>
  );

  const matchesPanel = (
    <MatchesTable
      records={state.records}
      config={activeSchema}
      weights={weights}
      onDeleteRecord={(matchKey) => dispatch({ type: "DELETE_RECORD", matchKey })}
      onClearAll={() => dispatch({ type: "CLEAR_ALL_RECORDS" })}
    />
  );

  const analyticsPanel = (
    <AnalyticsWorkspace
      records={state.records}
      config={activeSchema}
      weights={weights}
      onChangeWeights={handleChangeWeights}
      onResetWeights={handleResetWeights}
    />
  );

  return (
    <>
      {isMobileMaster ? (
        <div className="field-stack">
          <div className="master-tabs" role="tablist" aria-label="Master mobile views">
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "scanner"}
              className={`master-tab-btn ${mobileTab === "scanner" ? "master-tab-btn--active" : ""}`}
              onClick={() => setMobileTab("scanner")}
            >
              Scanner
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "matches"}
              className={`master-tab-btn ${mobileTab === "matches" ? "master-tab-btn--active" : ""}`}
              onClick={() => setMobileTab("matches")}
            >
              Matches ({state.records.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "analytics"}
              className={`master-tab-btn ${mobileTab === "analytics" ? "master-tab-btn--active" : ""}`}
              onClick={() => setMobileTab("analytics")}
            >
              Analytics
            </button>
          </div>

          {mobileTab !== "scanner" ? statusBanner : null}
          {mobileTab === "scanner" ? scannerPanel : null}
          {mobileTab === "matches" ? matchesPanel : null}
          {mobileTab === "analytics" ? analyticsPanel : null}
        </div>
      ) : (
        <div className="master-grid">
          {scannerPanel}

          <div className="master-right">
            <div className="master-tabs" role="tablist" aria-label="Master workspace views">
              <button
                type="button"
                role="tab"
                aria-selected={desktopTab === "matches"}
                className={`master-tab-btn ${desktopTab === "matches" ? "master-tab-btn--active" : ""}`}
                onClick={() => setDesktopTab("matches")}
              >
                Matches ({state.records.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={desktopTab === "analytics"}
                className={`master-tab-btn ${desktopTab === "analytics" ? "master-tab-btn--active" : ""}`}
                onClick={() => setDesktopTab("analytics")}
              >
                Analytics
              </button>
            </div>

            {desktopTab === "matches" ? matchesPanel : analyticsPanel}
          </div>
        </div>
      )}

      {state.pendingConflict && (
        <ConflictModal
          conflict={state.pendingConflict}
          onResolve={(choice) => dispatch({ type: "RESOLVE_CONFLICT", choice })}
        />
      )}
    </>
  );
}
