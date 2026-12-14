import type { ScouterAction } from "../../state/scouterReducer";
import type { FieldValue, GameFieldConfig } from "../../types/match";

interface ConfigFieldInputProps {
  field: GameFieldConfig;
  value: FieldValue;
  dispatch: (action: ScouterAction) => void;
}

export function ConfigFieldInput({ field, value, dispatch }: ConfigFieldInputProps) {
  if (field.type === "counter") {
    const count = typeof value === "number" ? value : Number(field.defaultValue);
    const min = field.min ?? 0;

    return (
      <div className="field-card">
        <div className="field-card__header">
          <span className="field-card__label">{field.label}</span>
        </div>
        <div className="counter-control">
          <button
            type="button"
            className="counter-btn"
            aria-label={`Decrease ${field.label}`}
            disabled={count <= min}
            onClick={() =>
              dispatch({ type: "ADJUST_COUNTER", fieldId: field.id, delta: -1 })
            }
          >
            −
          </button>
          <span className="counter-value" data-testid={`counter-value-${field.id}`}>
            {count}
          </span>
          <button
            type="button"
            className="counter-btn counter-btn--plus"
            aria-label={`Increase ${field.label}`}
            disabled={field.max !== undefined && count >= field.max}
            onClick={() =>
              dispatch({ type: "ADJUST_COUNTER", fieldId: field.id, delta: 1 })
            }
          >
            +
          </button>
        </div>
      </div>
    );
  }

  if (field.type === "boolean") {
    const active = Boolean(value);
    return (
      <div className="field-card">
        <div className="field-card__header">
          <span className="field-card__label">{field.label}</span>
        </div>
        <button
          type="button"
          className={`bool-toggle-btn ${active ? "bool-toggle-btn--on" : ""}`}
          aria-pressed={active}
          onClick={() => dispatch({ type: "TOGGLE_BOOLEAN", fieldId: field.id })}
        >
          {field.label}: {active ? "YES" : "NO"}
        </button>
      </div>
    );
  }

  const options = field.options ?? [];
  const selected = String(value);

  return (
    <div className="field-card">
      <div className="field-card__header">
        <span className="field-card__label">{field.label}</span>
      </div>
      <div className="select-grid">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            className={`select-option-btn ${selected === opt ? "select-option-btn--active" : ""}`}
            aria-pressed={selected === opt}
            onClick={() =>
              dispatch({ type: "SET_FIELD_VALUE", fieldId: field.id, value: opt })
            }
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
