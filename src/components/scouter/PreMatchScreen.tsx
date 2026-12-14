import { useEffect, useState, type FormEvent } from "react";
import { sanitizeLiveInput } from "../../protocol/qrWire";
import type { ScouterAction, ScouterState } from "../../state/scouterReducer";
import type { Alliance, MatchType } from "../../types/match";

interface PreMatchScreenProps {
  state: ScouterState;
  dispatch: (action: ScouterAction) => void;
}

export function PreMatchScreen({ state, dispatch }: PreMatchScreenProps) {
  const { prefs, activeDraft, history } = state;

  const [scouterName, setScouterName] = useState(
    activeDraft?.scouterName ?? prefs.scouterName,
  );
  const [matchNumber, setMatchNumber] = useState(
    String(activeDraft?.matchNumber ?? prefs.nextMatchNumber),
  );
  const [teamNumber, setTeamNumber] = useState(
    activeDraft ? String(activeDraft.teamNumber) : "",
  );
  const [alliance, setAlliance] = useState<Alliance>(
    activeDraft?.alliance ?? prefs.lastAlliance,
  );
  const [eventCode, setEventCode] = useState(prefs.eventCode);
  const [matchType, setMatchType] = useState<MatchType>(prefs.matchType);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeDraft) {
      setMatchNumber(String(prefs.nextMatchNumber));
      setTeamNumber("");
      setAlliance(prefs.lastAlliance);
    }
  }, [activeDraft, prefs.nextMatchNumber, prefs.lastAlliance]);

  function handleNameChange(raw: string) {
    const clean = sanitizeLiveInput(raw);
    setScouterName(clean);
    dispatch({ type: "UPDATE_PREFS", patch: { scouterName: clean } });
  }

  function handleAllianceSelect(next: Alliance) {
    setAlliance(next);
    dispatch({ type: "UPDATE_PREFS", patch: { lastAlliance: next } });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsedMatch = Number.parseInt(matchNumber, 10);
    const parsedTeam = Number.parseInt(teamNumber, 10);

    if (!scouterName.trim()) {
      setError("Enter scouter initials or name.");
      return;
    }
    if (!Number.isInteger(parsedMatch) || parsedMatch <= 0) {
      setError("Enter a valid positive Match #.");
      return;
    }
    if (!Number.isInteger(parsedTeam) || parsedTeam <= 0) {
      setError("Enter a valid positive Team #.");
      return;
    }

    setError(null);
    dispatch({
      type: "START_MATCH",
      payload: {
        scouterName,
        matchNumber: parsedMatch,
        teamNumber: parsedTeam,
        alliance,
        eventCode: eventCode.trim() || "2027va",
        matchType,
      },
    });
  }

  return (
    <section className="panel-card" aria-label="Pre-Match Setup">
      <form onSubmit={handleSubmit} className="field-stack">
        <div>
          <label className="field-label" htmlFor="scouter-initials">
            Scouter Initials
          </label>
          <input
            id="scouter-initials"
            type="text"
            className="text-input"
            placeholder="e.g. Alex"
            maxLength={24}
            value={scouterName}
            onChange={(e) => handleNameChange(e.target.value)}
            autoComplete="off"
          />
        </div>

        <div className="form-grid-2">
          <div>
            <label className="field-label" htmlFor="match-number">
              Match #
            </label>
            <input
              id="match-number"
              type="number"
              inputMode="numeric"
              min={1}
              className="text-input"
              value={matchNumber}
              onChange={(e) => setMatchNumber(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="team-number">
              Team #
            </label>
            <input
              id="team-number"
              type="number"
              inputMode="numeric"
              min={1}
              className="text-input"
              placeholder="e.g. 122"
              value={teamNumber}
              onChange={(e) => setTeamNumber(e.target.value)}
            />
          </div>
        </div>

        <div>
          <span className="field-label">Alliance</span>
          <div className="alliance-toggle-grid">
            <button
              type="button"
              className={`alliance-btn ${alliance === "R" ? "alliance-btn--red-active" : ""}`}
              onClick={() => handleAllianceSelect("R")}
              aria-pressed={alliance === "R"}
            >
              RED ALLIANCE
            </button>
            <button
              type="button"
              className={`alliance-btn ${alliance === "B" ? "alliance-btn--blue-active" : ""}`}
              onClick={() => handleAllianceSelect("B")}
              aria-pressed={alliance === "B"}
            >
              BLUE ALLIANCE
            </button>
          </div>
        </div>

        <details className="settings-details">
          <summary>
            Event Settings ({eventCode || "2027va"} · {matchType})
          </summary>
          <div className="settings-details__body form-grid-2">
            <div>
              <label className="field-label" htmlFor="event-code">
                Event Code
              </label>
              <input
                id="event-code"
                type="text"
                className="text-input"
                value={eventCode}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^a-zA-Z0-9]/g, "");
                  setEventCode(val);
                  dispatch({ type: "UPDATE_PREFS", patch: { eventCode: val } });
                }}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="match-type">
                Match Type
              </label>
              <select
                id="match-type"
                className="select-input"
                value={matchType}
                onChange={(e) => {
                  const next = e.target.value as MatchType;
                  setMatchType(next);
                  dispatch({ type: "UPDATE_PREFS", patch: { matchType: next } });
                }}
              >
                <option value="qm">Quals (qm)</option>
                <option value="p">Practice (p)</option>
                <option value="sf">Playoffs (sf)</option>
              </select>
            </div>
          </div>
        </details>

        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn--primary btn--xl">
          {activeDraft ? "RESUME MATCH →" : "START MATCH →"}
        </button>

        {activeDraft && (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => dispatch({ type: "DISCARD_DRAFT" })}
          >
            Discard In-Progress Match &amp; Start Fresh
          </button>
        )}

        {history.length > 0 && !activeDraft && (
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => dispatch({ type: "OPEN_HISTORY_SCREEN" })}
          >
            View Match History &amp; QR Codes ({history.length})
          </button>
        )}
      </form>
    </section>
  );
}
