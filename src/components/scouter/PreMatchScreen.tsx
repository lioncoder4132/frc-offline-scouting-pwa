import { useEffect, useState, type FormEvent } from "react";
import { getSchemaId } from "../../config/gameConfig";
import { getSchemaDisplayName } from "../../config/schemaRegistry";
import { sanitizeLiveInput } from "../../protocol/qrWire";
import type { ScouterAction, ScouterState } from "../../state/scouterReducer";
import type { Alliance, GameConfig, MatchType } from "../../types/match";

const SCOUTER_NAME_PATTERN = /^\p{L}[\p{L}'-]*\s+\p{L}\.?$/u;

export function normalizeScouterName(raw: string): string {
  return sanitizeLiveInput(raw).trim().replace(/\s+/g, " ");
}

export function isValidScouterName(raw: string): boolean {
  return SCOUTER_NAME_PATTERN.test(normalizeScouterName(raw));
}

interface PreMatchScreenProps {
  state: ScouterState;
  dispatch: (action: ScouterAction) => void;
  allSchemas: readonly GameConfig[];
  onSelectSchema: (schemaId: string) => void;
  onOpenSchemaManager: () => void;
}

export function PreMatchScreen({
  state,
  dispatch,
  allSchemas,
  onSelectSchema,
  onOpenSchemaManager,
}: PreMatchScreenProps) {
  const { prefs, activeDraft, history, config } = state;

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
      setScouterName(prefs.scouterName);
      setMatchNumber(String(prefs.nextMatchNumber));
      setTeamNumber("");
      setAlliance(prefs.lastAlliance);
      setEventCode(prefs.eventCode);
      setMatchType(prefs.matchType);
    }
    // Only reset form fields when draft clears, match advances, or schema switches
    // so editing name/alliance/event settings never wipes typed Match # or Team #.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDraft, prefs.nextMatchNumber, config]);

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
    const normalizedName = normalizeScouterName(scouterName);
    const parsedMatch = Number.parseInt(matchNumber, 10);
    const parsedTeam = Number.parseInt(teamNumber, 10);

    if (!isValidScouterName(normalizedName)) {
      setError("Enter first name and last initial (e.g. Alex M.).");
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
        scouterName: normalizedName,
        matchNumber: parsedMatch,
        teamNumber: parsedTeam,
        alliance,
        eventCode: eventCode.trim() || config.defaultEventCode,
        matchType,
      },
    });
  }

  const activeSchemaId = getSchemaId(config);

  return (
    <section className="panel-card" aria-label="Pre-Match Setup">
      <div className="schema-selector-box">
        <div className="schema-selector-box__head">
          <label className="field-label" htmlFor="game-schema-select" style={{ marginBottom: 0 }}>
            Game Schema / Year
          </label>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onOpenSchemaManager}
          >
            Manage / Edit
          </button>
        </div>
        <select
          id="game-schema-select"
          className="select-input text-input--compact"
          value={activeSchemaId}
          disabled={activeDraft !== null}
          onChange={(e) => onSelectSchema(e.target.value)}
        >
          {allSchemas.map((schema) => (
            <option key={getSchemaId(schema)} value={getSchemaId(schema)}>
              {getSchemaDisplayName(schema)} ({schema.fields.length} fields)
            </option>
          ))}
        </select>
        {activeDraft ? (
          <span style={{ fontSize: "0.75rem", color: "var(--signal-warn)" }}>
            Finish or discard the in-progress match to switch schemas.
          </span>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} className="field-stack">
        <div>
          <label className="field-label" htmlFor="scouter-name">
            Scouter Name (First + Last Initial)
          </label>
          <input
            id="scouter-name"
            type="text"
            className="text-input"
            placeholder="e.g. Alex M."
            maxLength={28}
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
            Event Settings ({eventCode || config.defaultEventCode} · {matchType})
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
