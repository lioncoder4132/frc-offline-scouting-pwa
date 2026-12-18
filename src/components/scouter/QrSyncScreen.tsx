import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { serializeMatchToWire } from "../../protocol/qrWire";
import type { ScouterAction, ScouterState } from "../../state/scouterReducer";

interface QrSyncScreenProps {
  state: ScouterState;
  dispatch: (action: ScouterAction) => void;
}

type QueueMode = "unsynced" | "all" | "selected";
type SpeedMs = 1500 | 800 | 450;

const SPEED_OPTIONS: { ms: SpeedMs; label: string }[] = [
  { ms: 1500, label: "Slow (1.5s)" },
  { ms: 800, label: "Normal (0.8s)" },
  { ms: 450, label: "Fast (0.45s)" },
];

export function QrSyncScreen({ state, dispatch }: QrSyncScreenProps) {
  const [copied, setCopied] = useState(false);
  const [queueMode, setQueueMode] = useState<QueueMode>(() =>
    state.history.some((m) => !m.synced) ? "unsynced" : "all",
  );
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(() => new Set());
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState<SpeedMs>(800);
  const [loop, setLoop] = useState(true);
  const [passCount, setPassCount] = useState(1);

  const unsyncedCount = useMemo(
    () => state.history.filter((m) => !m.synced).length,
    [state.history],
  );

  const activeQueue = useMemo(() => {
    let items = state.history;
    if (queueMode === "unsynced") {
      items = state.history.filter((m) => !m.synced);
    } else if (queueMode === "selected") {
      items = state.history.filter((m) => checkedKeys.has(m.matchKey));
    }
    return [...items].sort((a, b) => {
      if (a.matchNumber !== b.matchNumber) return a.matchNumber - b.matchNumber;
      return a.updatedAt - b.updatedAt;
    });
  }, [state.history, queueMode, checkedKeys]);

  const queueIndex = activeQueue.findIndex((m) => m.matchKey === state.selectedQrKey);
  const effectiveIndex = queueIndex >= 0 ? queueIndex : 0;

  // Stop playing if queue shrinks to 0 or 1
  useEffect(() => {
    if (isPlaying && activeQueue.length <= 1) {
      setIsPlaying(false);
    }
  }, [isPlaying, activeQueue.length]);

  // Burst playback interval
  useEffect(() => {
    if (!isPlaying || activeQueue.length <= 1) return;

    const timer = window.setInterval(() => {
      const currentIdx = activeQueue.findIndex((m) => m.matchKey === state.selectedQrKey);
      const safeIdx = currentIdx >= 0 ? currentIdx : 0;
      const nextIdx = safeIdx + 1;

      if (nextIdx >= activeQueue.length) {
        if (loop) {
          setPassCount((p) => p + 1);
          dispatch({ type: "SELECT_HISTORY_QR", matchKey: activeQueue[0]!.matchKey });
        } else {
          setIsPlaying(false);
        }
      } else {
        dispatch({ type: "SELECT_HISTORY_QR", matchKey: activeQueue[nextIdx]!.matchKey });
      }
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, speedMs, loop, activeQueue, state.selectedQrKey, dispatch]);

  const selectedMatch =
    (isPlaying && activeQueue.length > 0 ? activeQueue[effectiveIndex] : undefined) ??
    state.history.find((m) => m.matchKey === state.selectedQrKey) ??
    activeQueue[0] ??
    state.history[0];

  if (!selectedMatch) {
    return (
      <section className="panel-card">
        <p>No completed matches yet.</p>
        <button
          type="button"
          className="btn btn--primary btn--xl"
          onClick={() => dispatch({ type: "START_NEXT_MATCH" })}
        >
          Start Match
        </button>
      </section>
    );
  }

  const wireString = serializeMatchToWire(selectedMatch, state.config);

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(wireString);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function handleStep(delta: -1 | 1) {
    if (activeQueue.length === 0) return;
    const baseIdx = queueIndex >= 0 ? queueIndex : 0;
    const nextIdx = (baseIdx + delta + activeQueue.length) % activeQueue.length;
    dispatch({ type: "SELECT_HISTORY_QR", matchKey: activeQueue[nextIdx]!.matchKey });
  }

  function handleTogglePlay() {
    if (activeQueue.length <= 1) return;
    if (!isPlaying) {
      if (queueIndex < 0 && activeQueue[0]) {
        dispatch({ type: "SELECT_HISTORY_QR", matchKey: activeQueue[0].matchKey });
      }
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  }

  function handleToggleCheck(matchKey: string) {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(matchKey)) next.delete(matchKey);
      else next.add(matchKey);
      return next;
    });
  }

  function handleMarkQueueSynced() {
    if (activeQueue.length === 0) return;
    setIsPlaying(false);
    dispatch({
      type: "MARK_HISTORY_SYNCED",
      matchKeys: activeQueue.map((m) => m.matchKey),
      synced: true,
    });
  }

  const frameNumber = activeQueue.length > 0 ? effectiveIndex + 1 : 0;
  const progressPct =
    activeQueue.length > 0 ? Math.round((frameNumber / activeQueue.length) * 100) : 0;

  return (
    <section className="field-stack" aria-label="QR Sync and Match History">
      <div className="panel-card qr-stage">
        <div className="qr-card" data-testid="qr-card">
          <QRCodeSVG
            value={wireString}
            size={240}
            bgColor="#ffffff"
            fgColor="#000000"
            level="M"
            marginSize={4}
          />
        </div>

        <div className="qr-match-badge">
          <span
            className={`alliance-dot ${
              selectedMatch.alliance === "R" ? "alliance-dot--red" : "alliance-dot--blue"
            }`}
          />
          <span>
            Match {selectedMatch.matchNumber} - Team {selectedMatch.teamNumber}
          </span>
          <span
            className={`sync-pill ${selectedMatch.synced ? "sync-pill--done" : "sync-pill--pending"}`}
          >
            {selectedMatch.synced ? "Synced" : "Unsynced"}
          </span>
        </div>

        {/* Animated Burst Playback Controls */}
        <div className="qr-burst-box" aria-label="Animated QR Burst Controls">
          <div className="qr-burst-box__status">
            <span className="mono" data-testid="burst-frame-status">
              {activeQueue.length > 0
                ? `Frame ${frameNumber} / ${activeQueue.length} · Pass ${passCount}`
                : "Queue empty"}
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {isPlaying ? "Playing Burst" : "Paused"}
            </span>
          </div>

          <div className="burst-progress-track" aria-hidden="true">
            <div className="burst-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="burst-primary-controls">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={activeQueue.length <= 1}
              onClick={() => handleStep(-1)}
            >
              ◀ Prev
            </button>
            <button
              type="button"
              className={`btn ${isPlaying ? "btn--amber" : "btn--primary"}`}
              style={{ flex: 1 }}
              disabled={activeQueue.length <= 1}
              onClick={handleTogglePlay}
            >
              {isPlaying
                ? "⏸ Pause Burst"
                : `▶ Play Burst (${activeQueue.length})`}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={activeQueue.length <= 1}
              onClick={() => handleStep(1)}
            >
              Next ▶
            </button>
          </div>

          <div className="burst-secondary-controls">
            <div className="speed-pills" role="group" aria-label="Burst speed">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.ms}
                  type="button"
                  className={`speed-pill ${speedMs === opt.ms ? "speed-pill--active" : ""}`}
                  onClick={() => setSpeedMs(opt.ms)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`btn btn--sm ${loop ? "btn--secondary" : "btn--ghost"}`}
              aria-pressed={loop}
              onClick={() => setLoop((l) => !l)}
            >
              Loop: {loop ? "On" : "Off"}
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={activeQueue.length === 0}
              onClick={handleMarkQueueSynced}
            >
              Mark Synced
            </button>
          </div>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--xl"
          onClick={() => {
            setIsPlaying(false);
            dispatch({ type: "START_NEXT_MATCH" });
          }}
        >
          Next Match →
        </button>

        <details className="settings-details qr-manual-details">
          <summary>Manual QR Data &amp; Edit</summary>
          <div className="settings-details__body field-stack">
            <div className="qr-wire-preview" data-testid="qr-wire-string">
              {wireString}
            </div>

            <div className="qr-actions">
              <button type="button" className="btn btn--secondary" onClick={handleCopy}>
                {copied ? "Copied!" : "Copy QR String"}
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setIsPlaying(false);
                  dispatch({ type: "EDIT_HISTORY_MATCH", matchKey: selectedMatch.matchKey });
                }}
              >
                Edit Match
              </button>
            </div>
          </div>
        </details>
      </div>

      <div className="panel-card">
        <div className="history-header-row">
          <span className="field-label" style={{ marginBottom: 0 }}>
            Match History ({state.history.length})
          </span>
          <div className="queue-mode-pills" role="tablist" aria-label="Burst queue filter">
            <button
              type="button"
              role="tab"
              aria-selected={queueMode === "unsynced"}
              className={`speed-pill ${queueMode === "unsynced" ? "speed-pill--active" : ""}`}
              onClick={() => {
                setIsPlaying(false);
                setPassCount(1);
                setQueueMode("unsynced");
              }}
            >
              Unsynced ({unsyncedCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={queueMode === "all"}
              className={`speed-pill ${queueMode === "all" ? "speed-pill--active" : ""}`}
              onClick={() => {
                setIsPlaying(false);
                setPassCount(1);
                setQueueMode("all");
              }}
            >
              All ({state.history.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={queueMode === "selected"}
              className={`speed-pill ${queueMode === "selected" ? "speed-pill--active" : ""}`}
              onClick={() => {
                setIsPlaying(false);
                setPassCount(1);
                if (checkedKeys.size === 0) {
                  setCheckedKeys(new Set(state.history.map((m) => m.matchKey)));
                }
                setQueueMode("selected");
              }}
            >
              Custom ({checkedKeys.size})
            </button>
          </div>
        </div>

        {queueMode === "selected" && (
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setCheckedKeys(new Set(state.history.map((m) => m.matchKey)))}
            >
              Select All
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setCheckedKeys(new Set())}
            >
              Clear Selection
            </button>
          </div>
        )}

        <div className="history-list">
          {state.history.map((item) => {
            const isSelected = item.matchKey === selectedMatch.matchKey;
            const isChecked = checkedKeys.has(item.matchKey);
            return (
              <div
                key={item.matchKey}
                className={`history-item ${isSelected ? "history-item--selected" : ""}`}
              >
                {queueMode === "selected" && (
                  <input
                    type="checkbox"
                    aria-label={`Include Match ${item.matchNumber} Team ${item.teamNumber} in burst`}
                    checked={isChecked}
                    onChange={() => handleToggleCheck(item.matchKey)}
                    style={{ width: 18, height: 18, flexShrink: 0 }}
                  />
                )}
                <button
                  type="button"
                  className="history-item__select-btn"
                  onClick={() =>
                    dispatch({ type: "SELECT_HISTORY_QR", matchKey: item.matchKey })
                  }
                >
                  <div className="history-item__meta">
                    <span className="history-item__title">
                      Match {item.matchNumber} - Team {item.teamNumber}
                    </span>
                    <span className="history-item__sub">
                      {item.alliance === "R" ? "Red" : "Blue"} · {item.scouterName} ·{" "}
                      {item.matchKey}
                    </span>
                  </div>
                </button>
                <div className="history-item__right">
                  <button
                    type="button"
                    className={`sync-pill sync-pill--btn ${
                      item.synced ? "sync-pill--done" : "sync-pill--pending"
                    }`}
                    title="Toggle synced status"
                    onClick={() =>
                      dispatch({
                        type: "MARK_HISTORY_SYNCED",
                        matchKeys: [item.matchKey],
                        synced: !item.synced,
                      })
                    }
                  >
                    {item.synced ? "Synced" : "Unsynced"}
                  </button>
                  <span aria-hidden="true" style={{ fontSize: "0.78rem" }}>
                    {isSelected ? "Showing" : ""}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
