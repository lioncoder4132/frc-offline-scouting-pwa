import { GAME_CONFIG } from "../../../config/gameConfig";
import type { GameConfig, PointWeights } from "../../../types/match";

interface PointWeightsEditorProps {
  config?: GameConfig;
  weights: PointWeights;
  onChangeWeights: (next: PointWeights) => void;
  onResetDefaults: () => void;
}

export function PointWeightsEditor({
  config = GAME_CONFIG,
  weights,
  onChangeWeights,
  onResetDefaults,
}: PointWeightsEditorProps) {
  function updateNumericWeight(fieldId: string, raw: string) {
    const parsed = raw === "" ? 0 : Number(raw);
    if (!Number.isFinite(parsed)) return;
    onChangeWeights({
      ...weights,
      [fieldId]: parsed,
    });
  }

  function updateOptionWeight(fieldId: string, option: string, raw: string) {
    const parsed = raw === "" ? 0 : Number(raw);
    if (!Number.isFinite(parsed)) return;
    const currentMap =
      typeof weights[fieldId] === "object" && weights[fieldId] !== null
        ? (weights[fieldId] as Record<string, number>)
        : {};
    onChangeWeights({
      ...weights,
      [fieldId]: {
        ...currentMap,
        [option]: parsed,
      },
    });
  }

  return (
    <details className="settings-details">
      <summary>Point Weights (Live Scoring Model)</summary>
      <div className="settings-details__body field-stack">
        <div className="weights-grid">
          {config.fields.map((field) => {
            if (field.type === "select") {
              const map =
                typeof weights[field.id] === "object" && weights[field.id] !== null
                  ? (weights[field.id] as Record<string, number>)
                  : {};
              return (field.options ?? []).map((opt) => {
                const inputId = `weight-${field.id}-${opt}`;
                return (
                  <div key={`${field.id}-${opt}`} className="weight-item">
                    <label htmlFor={inputId}>
                      {field.phase.toUpperCase()} {field.label} ({opt})
                    </label>
                    <input
                      id={inputId}
                      type="number"
                      step="0.5"
                      className="text-input text-input--compact mono"
                      value={map[opt] ?? 0}
                      onChange={(e) => updateOptionWeight(field.id, opt, e.target.value)}
                    />
                  </div>
                );
              });
            }

            const inputId = `weight-${field.id}`;
            const val = typeof weights[field.id] === "number" ? (weights[field.id] as number) : 0;
            return (
              <div key={field.id} className="weight-item">
                <label htmlFor={inputId}>
                  {field.phase.toUpperCase()} {field.label} (
                  {field.type === "counter" ? "pts / unit" : "pts if Yes"})
                </label>
                <input
                  id={inputId}
                  type="number"
                  step="0.5"
                  className="text-input text-input--compact mono"
                  value={val}
                  onChange={(e) => updateNumericWeight(field.id, e.target.value)}
                />
              </div>
            );
          })}
        </div>

        <div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onResetDefaults}
          >
            Reset Default Weights
          </button>
        </div>
      </div>
    </details>
  );
}
