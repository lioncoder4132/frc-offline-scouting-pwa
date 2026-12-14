import { GAME_CONFIG } from "../config/gameConfig";

export type AppMode = "scouter" | "master";

interface ModeSwitchHeaderProps {
  mode: AppMode;
  onChangeMode: (next: AppMode) => void;
  hasActiveMatch: boolean;
}

export function ModeSwitchHeader({
  mode,
  onChangeMode,
  hasActiveMatch,
}: ModeSwitchHeaderProps) {
  function handleSwitch(next: AppMode) {
    if (next === mode) return;
    if (next === "master" && hasActiveMatch) {
      // Active draft is already persisted synchronously to localStorage on every tap.
    }
    onChangeMode(next);
  }

  return (
    <header className="mode-header">
      <div className="mode-header__brand">
        <h1 className="mode-header__title">{GAME_CONFIG.branding.title}</h1>
        {GAME_CONFIG.branding.teamLabel ? (
          <span className="mode-header__team">{GAME_CONFIG.branding.teamLabel}</span>
        ) : null}
        <span className="status-dot-badge" aria-label="Offline Ready">
          <span className="status-dot-badge__dot" aria-hidden="true" />
          LOCAL
        </span>
      </div>

      <nav className="mode-switch" aria-label="Application mode">
        <button
          type="button"
          className={`mode-switch__btn ${mode === "scouter" ? "mode-switch__btn--active" : ""}`}
          onClick={() => handleSwitch("scouter")}
          aria-pressed={mode === "scouter"}
        >
          Scouter
        </button>
        <button
          type="button"
          className={`mode-switch__btn ${mode === "master" ? "mode-switch__btn--active" : ""}`}
          onClick={() => handleSwitch("master")}
          aria-pressed={mode === "master"}
        >
          Master
        </button>
      </nav>
    </header>
  );
}
