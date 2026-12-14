import { useReducer, useState } from "react";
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
import type { PointWeights } from "../../types/match";
import { playScanBeep } from "../../utils/beep";
import { ConflictModal } from "./ConflictModal";
import { ManualImportBox } from "./ManualImportBox";
import { MatchesTable } from "./MatchesTable";
import { WebcamScanner } from "./WebcamScanner";
import { AnalyticsWorkspace } from "./analytics/AnalyticsWorkspace";

type DesktopWorkspaceTab = "matches" | "analytics";
type MobileWorkspaceTab = "scanner" | "matches" | "analytics";

export function MasterDashboard() {
  const [state, dispatch] = useReducer(
    persistingMasterReducer,
    undefined,
    createInitialMasterState,
  );
  const [muted, setMuted] = useState(false);
  const [weights, setWeights] = useState<PointWeights>(() => loadPointWeights());
  const [desktopTab, setDesktopTab] = useState<DesktopWorkspaceTab>("matches");
  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>("scanner");

  const isMobileMaster = useMediaQuery("(max-width: 1023px)");

  function handleIngestWire(raw: string) {
    const next = masterReducer(state, { type: "INGEST_WIRE", raw });
    if (!muted && next.statusBanner.kind !== "idle") {
      playScanBeep(next.statusBanner.kind);
    }
    dispatch({ type: "INGEST_WIRE", raw });
  }

  function handleChangeWeights(next: PointWeights) {
    setWeights(next);
    savePointWeights(next);
  }

  function handleResetWeights() {
    setWeights(resetPointWeights());
  }

  const statusBanner = (
    <div
      className={`status-banner status-banner--${state.statusBanner.kind}`}
      role="status"
      aria-live="polite"
    >
      {state.statusBanner.message}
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
      onDeleteRecord={(matchKey) => dispatch({ type: "DELETE_RECORD", matchKey })}
      onClearAll={() => dispatch({ type: "CLEAR_ALL_RECORDS" })}
    />
  );

  const analyticsPanel = (
    <AnalyticsWorkspace
      records={state.records}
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
