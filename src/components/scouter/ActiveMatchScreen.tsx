import { useState } from "react";
import { getFieldsByPhase } from "../../config/gameConfig";
import { MAX_NOTES_LENGTH } from "../../protocol/qrWire";
import type { ScouterAction, ScouterState } from "../../state/scouterReducer";
import type { FieldPhase } from "../../types/match";
import { ConfigFieldInput } from "./ConfigFieldInput";

interface ActiveMatchScreenProps {
  state: ScouterState;
  dispatch: (action: ScouterAction) => void;
}

const TABS: { id: FieldPhase; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "teleop", label: "Teleop" },
  { id: "endgame", label: "Endgame" },
];

export function ActiveMatchScreen({ state, dispatch }: ActiveMatchScreenProps) {
  const [activeTab, setActiveTab] = useState<FieldPhase>("auto");
  const draft = state.activeDraft;

  if (!draft) {
    return null;
  }

  const phaseFields = getFieldsByPhase(activeTab, state.config);
  const topbarClass =
    draft.alliance === "R" ? "active-topbar active-topbar--red" : "active-topbar active-topbar--blue";
  const notesLen = draft.notes.length;
  const notesCounterClass =
    notesLen >= MAX_NOTES_LENGTH
      ? "notes-counter notes-counter--limit"
      : notesLen >= MAX_NOTES_LENGTH - 25
        ? "notes-counter notes-counter--warn"
        : "notes-counter";

  return (
    <section className="field-stack" aria-label="Active Match">
      <div className={topbarClass}>
        <div className="active-topbar__meta">
          <span className="active-topbar__title">
            Match {draft.matchNumber} - Team {draft.teamNumber}
          </span>
          <span className="active-topbar__sub">
            {draft.alliance === "R" ? "Red Alliance" : "Blue Alliance"} · {draft.scouterName}
            {state.editingOriginalKey ? " · Editing" : ""}
          </span>
        </div>

        <button
          type="button"
          className="btn btn--amber"
          disabled={state.undoStack.length === 0}
          onClick={() => dispatch({ type: "UNDO" })}
        >
          UNDO LAST TAP{state.undoStack.length > 0 ? ` (${state.undoStack.length})` : ""}
        </button>
      </div>

      <div className="phase-tabs" role="tablist" aria-label="Match phases">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`phase-tab ${activeTab === tab.id ? "phase-tab--active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="field-stack" role="tabpanel">
        {phaseFields.length === 0 ? (
          <div className="panel-card" style={{ color: "var(--text-muted)", textAlign: "center" }}>
            No fields configured for {activeTab.toUpperCase()}.
          </div>
        ) : (
          phaseFields.map((field) => (
            <ConfigFieldInput
              key={field.id}
              field={field}
              value={draft.fields[field.id] ?? field.defaultValue}
              dispatch={dispatch}
            />
          ))
        )}

        {activeTab === "endgame" && (
          <div className="field-card">
            <div className="notes-label-row">
              <label className="field-label" htmlFor="match-notes" style={{ marginBottom: 0 }}>
                Match Notes (pipe &quot;|&quot; stripped automatically)
              </label>
              <span className={`${notesCounterClass} mono`} data-testid="notes-char-counter">
                {notesLen} / {MAX_NOTES_LENGTH}
              </span>
            </div>
            <textarea
              id="match-notes"
              className="notes-input"
              placeholder="Fast cycle time, weak defense..."
              maxLength={MAX_NOTES_LENGTH}
              value={draft.notes}
              onChange={(e) => dispatch({ type: "SET_NOTES", notes: e.target.value })}
            />
          </div>
        )}
      </div>

      <div className="active-bottom-bar">
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => dispatch({ type: "BACK_TO_SETUP" })}
        >
          ← Setup
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => dispatch({ type: "FINISH_MATCH" })}
        >
          FINISH &amp; QR →
        </button>
      </div>
    </section>
  );
}
