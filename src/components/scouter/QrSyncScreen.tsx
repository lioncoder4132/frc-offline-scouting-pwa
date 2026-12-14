import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { GAME_CONFIG } from "../../config/gameConfig";
import { serializeMatchToWire } from "../../protocol/qrWire";
import type { ScouterAction, ScouterState } from "../../state/scouterReducer";

interface QrSyncScreenProps {
  state: ScouterState;
  dispatch: (action: ScouterAction) => void;
}

export function QrSyncScreen({ state, dispatch }: QrSyncScreenProps) {
  const [copied, setCopied] = useState(false);

  const selectedMatch =
    state.history.find((m) => m.matchKey === state.selectedQrKey) ?? state.history[0];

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

  const wireString = serializeMatchToWire(selectedMatch, GAME_CONFIG);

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
        </div>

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
            onClick={() =>
              dispatch({ type: "EDIT_HISTORY_MATCH", matchKey: selectedMatch.matchKey })
            }
          >
            Edit Match
          </button>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--xl"
          onClick={() => dispatch({ type: "START_NEXT_MATCH" })}
        >
          Next Match →
        </button>
      </div>

      <div className="panel-card">
        <span className="field-label">Match History ({state.history.length})</span>
        <div className="history-list">
          {state.history.map((item) => {
            const isSelected = item.matchKey === selectedMatch.matchKey;
            return (
              <button
                key={item.matchKey}
                type="button"
                className={`history-item ${isSelected ? "history-item--selected" : ""}`}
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
                <span aria-hidden="true">{isSelected ? "Showing QR" : "Show QR"}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
